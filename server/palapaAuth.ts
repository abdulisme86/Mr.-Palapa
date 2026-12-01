import crypto from 'node:crypto';
import type { Request } from 'express';
import type { PalapaChatRequest, PalapaContextType } from './types.ts';

export const VALID_PALAPA_CONTEXT_TYPES = new Set<PalapaContextType>([
  'general',
  'troubleshooting',
  'maintenance',
  'asset_health',
  'reliability',
  'process_engineering',
  'calculation',
  'document_qa',
  'safety_review',
]);

const MAX_MESSAGE_CHARS = 8000;
const MAX_AUTHORIZED_CONTEXT_BYTES = 65536; // 64 KB
const SAFE_ID_REGEX = /^[a-zA-Z0-9._:/-]{1,128}$/;
const SAFE_CONV_ID_REGEX = /^[a-zA-Z0-9_-]{4,128}$/;

export interface VerifiedPalapaContext {
  authMode: 'trusted_service_key' | 'verified_jwt' | 'standalone_public';
  isEnterpriseVerified: boolean;
  isTrustedBackend: boolean;
  organizationId: string;
  userId: string;
  userRole: string;
  plantId?: string;
  assetId?: string;
  contextType: PalapaContextType;
  conversationId?: string;
  message: string;
  authorizedContext?: Record<string, unknown>;
  unverifiedClaimsIgnored: boolean;
}

export class PalapaAuthError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function timingSafeSecretEqual(candidate: string, expected: string): boolean {
  const candidateDigest = crypto.createHash('sha256').update(candidate, 'utf8').digest();
  const expectedDigest = crypto.createHash('sha256').update(expected, 'utf8').digest();
  return crypto.timingSafeEqual(candidateDigest, expectedDigest);
}

interface VerifiedJwtClaims {
  userId: string;
  organizationId: string;
  userRole: string;
  isTrustedBackend: boolean;
  allowedPlantIds?: string[];
}

function base64UrlToBuffer(segment: string): Buffer {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

function verifyValnusaHs256Jwt(token: string, secret: string): VerifiedJwtClaims {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new PalapaAuthError(401, 'INVALID_TOKEN', 'Malformed Bearer authentication token.');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  let header: { alg?: string; typ?: string };
  let payload: Record<string, unknown>;

  try {
    header = JSON.parse(base64UrlToBuffer(headerB64).toString('utf8')) as {
      alg?: string;
      typ?: string;
    };
    payload = JSON.parse(base64UrlToBuffer(payloadB64).toString('utf8')) as Record<
      string,
      unknown
    >;
  } catch {
    throw new PalapaAuthError(401, 'INVALID_TOKEN', 'Unable to decode Bearer token payload.');
  }

  if (header.alg !== 'HS256') {
    throw new PalapaAuthError(
      401,
      'UNSUPPORTED_TOKEN_ALG',
      'Bearer token algorithm must be HS256.'
    );
  }

  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(`${headerB64}.${payloadB64}`)
    .digest();
  const actualSig = base64UrlToBuffer(signatureB64);

  if (actualSig.length !== expectedSig.length || !crypto.timingSafeEqual(actualSig, expectedSig)) {
    throw new PalapaAuthError(401, 'INVALID_SIGNATURE', 'Bearer token signature verification failed.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.nbf === 'number' && payload.nbf > nowSec + 30) {
    throw new PalapaAuthError(401, 'TOKEN_NOT_ACTIVE', 'Bearer token is not active yet.');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new PalapaAuthError(401, 'TOKEN_EXPIRED', 'Bearer token is expired or missing exp claim.');
  }

  const rawUserId =
    typeof payload.user_id === 'string'
      ? payload.user_id.trim()
      : typeof payload.sub === 'string'
        ? payload.sub.trim()
        : '';
  const rawOrgId =
    typeof payload.organization_id === 'string'
      ? payload.organization_id.trim()
      : typeof payload.org_id === 'string'
        ? payload.org_id.trim()
        : '';
  const rawRole =
    typeof payload.user_role === 'string'
      ? payload.user_role.trim()
      : typeof payload.role === 'string'
        ? payload.role.trim()
        : '';

  if (!rawUserId || !rawOrgId || !rawRole) {
    throw new PalapaAuthError(
      401,
      'INCOMPLETE_TOKEN_CLAIMS',
      'Verified token must include user_id/sub, organization_id/org_id, and user_role/role claims.'
    );
  }

  const isTrustedBackend =
    payload.trusted_backend === true || payload.actor_type === 'service';

  const allowedPlantIds = Array.isArray(payload.allowed_plant_ids)
    ? payload.allowed_plant_ids.filter((id): id is string => typeof id === 'string')
    : undefined;

  return {
    userId: rawUserId,
    organizationId: rawOrgId,
    userRole: rawRole,
    isTrustedBackend,
    allowedPlantIds,
  };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function validateOptionalSafeId(
  value: unknown,
  fieldName: string,
  regex: RegExp = SAFE_ID_REGEX
): string | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value !== 'string') {
    throw new PalapaAuthError(400, 'INVALID_REQUEST', `${fieldName} must be a string.`);
  }
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (!regex.test(trimmed)) {
    throw new PalapaAuthError(
      400,
      'INVALID_REQUEST',
      `${fieldName} contains unsupported characters or exceeds length limits.`
    );
  }
  return trimmed;
}

export function validateAndAuthorizePalapaRequest(req: Request): VerifiedPalapaContext {
  if (!isPlainObject(req.body)) {
    throw new PalapaAuthError(400, 'INVALID_REQUEST', 'Request body must be a JSON object.');
  }

  const body = req.body as Partial<PalapaChatRequest>;

  if (typeof body.message !== 'string' || !body.message.trim()) {
    throw new PalapaAuthError(400, 'INVALID_REQUEST', 'message is required and must be a non-empty string.');
  }
  const message = body.message.trim();
  if (message.length > MAX_MESSAGE_CHARS) {
    throw new PalapaAuthError(
      400,
      'INVALID_REQUEST',
      `message exceeds maximum allowed length of ${MAX_MESSAGE_CHARS} characters.`
    );
  }

  const rawContextType =
    typeof body.context_type === 'string' && body.context_type.trim()
      ? body.context_type.trim()
      : 'general';
  if (!VALID_PALAPA_CONTEXT_TYPES.has(rawContextType as PalapaContextType)) {
    throw new PalapaAuthError(
      400,
      'INVALID_REQUEST',
      `context_type must be one of: ${Array.from(VALID_PALAPA_CONTEXT_TYPES).join(', ')}.`
    );
  }
  const contextType = rawContextType as PalapaContextType;

  const conversationId = validateOptionalSafeId(
    body.conversation_id,
    'conversation_id',
    SAFE_CONV_ID_REGEX
  );
  const plantId = validateOptionalSafeId(body.plant_id, 'plant_id');
  const assetId = validateOptionalSafeId(body.asset_id, 'asset_id');
  const bodyUserId = validateOptionalSafeId(body.user_id, 'user_id');
  const bodyOrgId = validateOptionalSafeId(body.organization_id, 'organization_id');

  let bodyUserRole: string | undefined;
  if (body.user_role !== undefined && body.user_role !== null && body.user_role !== '') {
    if (typeof body.user_role !== 'string') {
      throw new PalapaAuthError(400, 'INVALID_REQUEST', 'user_role must be a string.');
    }
    const trimmedRole = body.user_role.trim();
    if (trimmedRole.length > 64) {
      throw new PalapaAuthError(400, 'INVALID_REQUEST', 'user_role exceeds 64 characters.');
    }
    bodyUserRole = trimmedRole || undefined;
  }

  let authorizedContext: Record<string, unknown> | undefined;
  if (body.authorized_context !== undefined && body.authorized_context !== null) {
    if (!isPlainObject(body.authorized_context)) {
      throw new PalapaAuthError(
        400,
        'INVALID_REQUEST',
        'authorized_context must be a plain JSON object when provided.'
      );
    }
    const serializedBytes = Buffer.byteLength(JSON.stringify(body.authorized_context), 'utf8');
    if (serializedBytes > MAX_AUTHORIZED_CONTEXT_BYTES) {
      throw new PalapaAuthError(
        413,
        'CONTEXT_TOO_LARGE',
        `authorized_context exceeds ${MAX_AUTHORIZED_CONTEXT_BYTES} byte limit.`
      );
    }
    if (Object.keys(body.authorized_context).length > 0) {
      authorizedContext = body.authorized_context;
    }
  }

  // Inspect authentication headers
  const serviceKeyHeader = req.header('x-palapa-service-key')?.trim() ?? '';
  const authHeader = req.header('authorization')?.trim() ?? '';
  const hasBearer = /^Bearer\s+/i.test(authHeader);
  const bearerToken = hasBearer ? authHeader.replace(/^Bearer\s+/i, '').trim() : '';

  const configuredServiceKey = process.env.PALAPA_SERVICE_API_KEY?.trim() ?? '';
  const configuredJwtSecret = process.env.VALNUSA_AUTH_SECRET?.trim() ?? '';

  let hasValidServiceKey = false;
  if (serviceKeyHeader) {
    if (!configuredServiceKey) {
      throw new PalapaAuthError(
        401,
        'ENTERPRISE_AUTH_NOT_CONFIGURED',
        'Enterprise service-key authentication is not configured on this server.'
      );
    }
    if (!timingSafeSecretEqual(serviceKeyHeader, configuredServiceKey)) {
      throw new PalapaAuthError(401, 'INVALID_SERVICE_KEY', 'Invalid X-Palapa-Service-Key.');
    }
    hasValidServiceKey = true;
  }

  let jwtClaims: VerifiedJwtClaims | null = null;
  if (authHeader) {
    if (!hasBearer || !bearerToken) {
      throw new PalapaAuthError(
        401,
        'INVALID_AUTH_HEADER',
        'Authorization header must use Bearer <token> format.'
      );
    }
    if (!configuredJwtSecret) {
      throw new PalapaAuthError(
        401,
        'JWT_AUTH_NOT_CONFIGURED',
        'Signed Bearer token authentication is not configured on this server.'
      );
    }
    jwtClaims = verifyValnusaHs256Jwt(bearerToken, configuredJwtSecret);
  }

  // Case 1: Trusted VALNUSA backend (Service Key, optionally paired with verified JWT)
  if (hasValidServiceKey) {
    const effectiveOrgId = jwtClaims?.organizationId ?? bodyOrgId;
    const effectiveUserId = jwtClaims?.userId ?? bodyUserId;
    const effectiveRole = jwtClaims?.userRole ?? bodyUserRole;

    if (!effectiveOrgId || effectiveOrgId === 'standalone' || effectiveOrgId === 'public-standalone') {
      throw new PalapaAuthError(
        400,
        'MISSING_ENTERPRISE_ORG',
        'Trusted enterprise calls must supply a valid enterprise organization_id.'
      );
    }
    if (!effectiveUserId || !effectiveRole) {
      throw new PalapaAuthError(
        400,
        'MISSING_USER_IDENTITY',
        'Trusted enterprise calls must supply user_id and user_role.'
      );
    }
    if (jwtClaims) {
      if (bodyOrgId && bodyOrgId !== jwtClaims.organizationId) {
        throw new PalapaAuthError(
          403,
          'ORG_MISMATCH',
          'Request organization_id does not match verified token organization.'
        );
      }
      if (bodyUserId && bodyUserId !== jwtClaims.userId) {
        throw new PalapaAuthError(
          403,
          'USER_MISMATCH',
          'Request user_id does not match verified token user.'
        );
      }
      if (bodyUserRole && bodyUserRole !== jwtClaims.userRole) {
        throw new PalapaAuthError(
          403,
          'ROLE_MISMATCH',
          'Request user_role does not match verified token role.'
        );
      }
      if (
        plantId &&
        jwtClaims.allowedPlantIds &&
        !jwtClaims.allowedPlantIds.includes(plantId)
      ) {
        throw new PalapaAuthError(
          403,
          'PLANT_ACCESS_DENIED',
          'Token is not authorized for the requested plant_id.'
        );
      }
    }

    return {
      authMode: 'trusted_service_key',
      isEnterpriseVerified: true,
      isTrustedBackend: true,
      organizationId: effectiveOrgId,
      userId: effectiveUserId,
      userRole: effectiveRole,
      plantId,
      assetId,
      contextType,
      conversationId,
      message,
      authorizedContext,
      unverifiedClaimsIgnored: false,
    };
  }

  // Case 2: Signed VALNUSA Bearer JWT (without service key)
  if (jwtClaims) {
    if (bodyOrgId && bodyOrgId !== jwtClaims.organizationId) {
      throw new PalapaAuthError(
        403,
        'ORG_MISMATCH',
        'Request organization_id does not match verified token organization.'
      );
    }
    if (bodyUserId && bodyUserId !== jwtClaims.userId) {
      throw new PalapaAuthError(
        403,
        'USER_MISMATCH',
        'Request user_id does not match verified token user.'
      );
    }
    if (bodyUserRole && bodyUserRole !== jwtClaims.userRole) {
      throw new PalapaAuthError(
        403,
        'ROLE_MISMATCH',
        'Request user_role does not match verified token role.'
      );
    }
    if (
      plantId &&
      jwtClaims.allowedPlantIds &&
      !jwtClaims.allowedPlantIds.includes(plantId)
    ) {
      throw new PalapaAuthError(
        403,
        'PLANT_ACCESS_DENIED',
        'Token is not authorized for the requested plant_id.'
      );
    }
    if (authorizedContext && !jwtClaims.isTrustedBackend) {
      throw new PalapaAuthError(
        403,
        'UNTRUSTED_CONTEXT_INJECTION',
        'authorized_context can only be supplied by a trusted VALNUSA backend service.'
      );
    }

    return {
      authMode: 'verified_jwt',
      isEnterpriseVerified: true,
      isTrustedBackend: jwtClaims.isTrustedBackend,
      organizationId: jwtClaims.organizationId,
      userId: jwtClaims.userId,
      userRole: jwtClaims.userRole,
      plantId,
      assetId,
      contextType,
      conversationId,
      message,
      authorizedContext: jwtClaims.isTrustedBackend ? authorizedContext : undefined,
      unverifiedClaimsIgnored: false,
    };
  }

  // Case 3: Unverified browser / unauthenticated standalone request
  // Reject any attempt to claim an enterprise organization, plant, or inject authorized_context.
  if (authorizedContext) {
    throw new PalapaAuthError(
      401,
      'ENTERPRISE_AUTH_REQUIRED',
      'authorized_context requires trusted VALNUSA backend authentication.'
    );
  }
  if (
    (bodyOrgId && bodyOrgId !== 'standalone' && bodyOrgId !== 'public-standalone') ||
    plantId
  ) {
    throw new PalapaAuthError(
      401,
      'ENTERPRISE_AUTH_REQUIRED',
      'Enterprise organization_id and plant_id access require verified VALNUSA authentication.'
    );
  }

  const unverifiedClaimsIgnored = Boolean(
    (bodyUserRole && bodyUserRole !== 'Standalone Engineer') ||
      (bodyUserId && bodyUserId !== 'usr-standalone-guest')
  );

  // Never trust browser-supplied user_role or user_id without verified auth
  return {
    authMode: 'standalone_public',
    isEnterpriseVerified: false,
    isTrustedBackend: false,
    organizationId: 'standalone',
    userId: 'usr-standalone-guest',
    userRole: 'Standalone Engineer',
    assetId,
    contextType,
    conversationId,
    message,
    authorizedContext: undefined,
    unverifiedClaimsIgnored,
  };
}
