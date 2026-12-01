import crypto from 'node:crypto';
import type {
  DocumentRecord,
  HydratedEngineeringCase,
  KnowledgeGraphEdge,
  KnowledgeGraphNode,
  KnowledgeNodeType,
  PidExtractionRecord,
} from './types.ts';

function slugNodeId(type: KnowledgeNodeType, labelOrTag: string): string {
  const clean = labelOrTag
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  return `kg-${type.toLowerCase()}-${clean || crypto.randomUUID().slice(0, 8)}`;
}

export function buildGraphFromDocument(doc: DocumentRecord): {
  nodes: KnowledgeGraphNode[];
  edges: KnowledgeGraphEdge[];
} {
  const now = new Date().toISOString();
  const nodes: KnowledgeGraphNode[] = [];
  const edges: KnowledgeGraphEdge[] = [];

  const docNodeId = slugNodeId('Document', `${doc.id}-${doc.name}`);
  nodes.push({
    id: docNodeId,
    label: doc.name,
    type: 'Document',
    discipline: doc.discipline,
    description: `${doc.collection} (${doc.pageCount}p)`,
    sourceDocumentId: doc.id,
    confidence: doc.confidenceScore ?? 0.92,
    verified: true,
    createdAt: now,
  });

  if (doc.equipmentTag) {
    const eqId = slugNodeId('Equipment', doc.equipmentTag);
    nodes.push({
      id: eqId,
      label: doc.equipmentCategory
        ? `${doc.equipmentTag} (${doc.equipmentCategory})`
        : doc.equipmentTag,
      type: 'Equipment',
      tag: doc.equipmentTag,
      discipline: doc.discipline,
      sourceDocumentId: doc.id,
      confidence: 0.95,
      verified: true,
      createdAt: now,
    });
    edges.push({
      id: `edge-${crypto.randomUUID().slice(0, 8)}`,
      sourceId: docNodeId,
      targetId: eqId,
      relation: 'DOCUMENTS_ASSET',
      evidence: `Document tag metadata: ${doc.equipmentTag}`,
      sourceDocumentId: doc.id,
      confidence: 0.95,
      verified: true,
      createdAt: now,
    });
  }

  for (const rawTag of doc.extractedTags ?? []) {
    const tag = rawTag.trim();
    if (!tag || tag.toLowerCase() === doc.equipmentTag?.toLowerCase()) continue;
    const isInstrument = /^(FT|PT|TT|LT|AT|FI|PI|TI|LI|FIC|PIC|TIC|LIC|AIT|PIT|TIT)[-_]?\d+/i.test(tag);
    const isValve = /^(XV|FV|PV|TV|LV|PCV|FCV|TCV|LCV|PSV|PRV|HV|MOV|SOV)[-_]?\d+/i.test(tag);
    const nodeType: KnowledgeNodeType = isInstrument
      ? 'Instrument'
      : isValve
        ? 'Valve'
        : 'Equipment';
    const targetId = slugNodeId(nodeType, tag);
    nodes.push({
      id: targetId,
      label: tag,
      type: nodeType,
      tag,
      sourceDocumentId: doc.id,
      confidence: doc.confidenceScore ?? 0.85,
      verified: false,
      createdAt: now,
    });
    edges.push({
      id: `edge-${crypto.randomUUID().slice(0, 8)}`,
      sourceId: docNodeId,
      targetId,
      relation: 'REFERENCES_TAG',
      evidence: `Extracted tag from ${doc.name}`,
      sourceDocumentId: doc.id,
      confidence: doc.confidenceScore ?? 0.85,
      verified: false,
      createdAt: now,
    });
  }

  return { nodes, edges };
}

export function buildGraphFromAnalysis(analysis: HydratedEngineeringCase): {
  nodes: KnowledgeGraphNode[];
  edges: KnowledgeGraphEdge[];
} {
  const now = new Date().toISOString();
  const nodes: KnowledgeGraphNode[] = [];
  const edges: KnowledgeGraphEdge[] = [];

  const eqTag = analysis.input.equipmentTag.trim();
  const eqId = slugNodeId('Equipment', eqTag);
  nodes.push({
    id: eqId,
    label: analysis.input.equipmentCategory
      ? `${eqTag} — ${analysis.input.equipmentCategory}`
      : eqTag,
    type: 'Equipment',
    tag: eqTag,
    discipline: analysis.input.discipline ?? analysis.input.problemCategory,
    sourceCaseId: analysis.id,
    confidence: 0.95,
    verified: true,
    createdAt: now,
  });

  if (analysis.input.reportedSymptoms) {
    const fmId = slugNodeId('FailureMode', `${eqTag}-${analysis.input.reportedSymptoms}`);
    nodes.push({
      id: fmId,
      label: analysis.input.reportedSymptoms.slice(0, 90),
      type: 'FailureMode',
      discipline: analysis.input.discipline,
      sourceCaseId: analysis.id,
      confidence: 0.9,
      verified: true,
      createdAt: now,
    });
    edges.push({
      id: `edge-${crypto.randomUUID().slice(0, 8)}`,
      sourceId: eqId,
      targetId: fmId,
      relation: 'EXPERIENCES_SYMPTOM',
      evidence: `Case ${analysis.id}`,
      confidence: 0.9,
      verified: true,
      createdAt: now,
    });

    for (const cause of analysis.possibleCauses.slice(0, 4)) {
      const rcId = slugNodeId('RootCause', cause.hypothesis);
      nodes.push({
        id: rcId,
        label: cause.hypothesis.slice(0, 95),
        type: 'RootCause',
        description: `Hypothesis (${cause.likelihood}): ${cause.supportingEvidence}`,
        sourceCaseId: analysis.id,
        confidence: cause.likelihood === 'High' ? 0.78 : cause.likelihood === 'Medium' ? 0.58 : 0.38,
        verified: false,
        createdAt: now,
      });
      edges.push({
        id: `edge-${crypto.randomUUID().slice(0, 8)}`,
        sourceId: fmId,
        targetId: rcId,
        relation: 'POSSIBLE_CAUSE_HYPOTHESIS',
        evidence: cause.distinguishingTest,
        confidence: cause.likelihood === 'High' ? 0.78 : 0.55,
        verified: false,
        createdAt: now,
      });
    }
  }

  for (const check of analysis.recommendedVerificationChecks.slice(0, 3)) {
    const actId = slugNodeId('CorrectiveAction', check.step);
    nodes.push({
      id: actId,
      label: check.step.slice(0, 90),
      type: 'CorrectiveAction',
      description: `${check.purpose} | Safety: ${check.safetyPrecaution}`,
      sourceCaseId: analysis.id,
      confidence: 0.85,
      verified: false,
      createdAt: now,
    });
    edges.push({
      id: `edge-${crypto.randomUUID().slice(0, 8)}`,
      sourceId: eqId,
      targetId: actId,
      relation: 'RECOMMENDED_VERIFICATION',
      evidence: check.expectedObservation,
      confidence: 0.85,
      verified: false,
      createdAt: now,
    });
  }

  return { nodes, edges };
}

export function buildGraphFromPid(pid: PidExtractionRecord): {
  nodes: KnowledgeGraphNode[];
  edges: KnowledgeGraphEdge[];
} {
  const now = new Date().toISOString();
  const verified = pid.verificationStatus === 'verified';
  const nodes: KnowledgeGraphNode[] = [];
  const edges: KnowledgeGraphEdge[] = [];
  const tagNodeMap = new Map<string, string>();

  let parentSystemId: string | null = null;
  for (let i = 0; i < pid.systemHierarchy.length; i++) {
    const name = pid.systemHierarchy[i].trim();
    if (!name) continue;
    const type: KnowledgeNodeType = i === 0 ? 'Plant' : i === 1 ? 'Process' : 'System';
    const sysId = slugNodeId(type, name);
    nodes.push({
      id: sysId,
      label: name,
      type,
      sourceDocumentId: pid.documentId,
      sourcePidId: pid.id,
      confidence: pid.confidenceScore,
      verified,
      createdAt: now,
    });
    if (parentSystemId) {
      edges.push({
        id: `edge-${crypto.randomUUID().slice(0, 8)}`,
        sourceId: parentSystemId,
        targetId: sysId,
        relation: 'CONTAINS_SYSTEM',
        sourceDocumentId: pid.documentId,
        sourcePidId: pid.id,
        confidence: pid.confidenceScore,
        verified,
        createdAt: now,
      });
    }
    parentSystemId = sysId;
  }

  for (const eq of pid.equipmentTags) {
    const id = slugNodeId('Equipment', eq.tag);
    tagNodeMap.set(eq.tag.toUpperCase(), id);
    nodes.push({
      id,
      label: eq.name ? `${eq.tag} (${eq.name})` : eq.tag,
      type: 'Equipment',
      tag: eq.tag,
      description: eq.category,
      sourceDocumentId: pid.documentId,
      sourcePidId: pid.id,
      confidence: eq.confidence,
      verified,
      createdAt: now,
    });
    if (parentSystemId) {
      edges.push({
        id: `edge-${crypto.randomUUID().slice(0, 8)}`,
        sourceId: parentSystemId,
        targetId: id,
        relation: 'HAS_EQUIPMENT',
        sourceDocumentId: pid.documentId,
        sourcePidId: pid.id,
        confidence: eq.confidence,
        verified,
        createdAt: now,
      });
    }
  }

  for (const inst of pid.instrumentTags) {
    const id = slugNodeId('Instrument', inst.tag);
    tagNodeMap.set(inst.tag.toUpperCase(), id);
    nodes.push({
      id,
      label: `${inst.tag} (${inst.functionType})`,
      type: 'Instrument',
      tag: inst.tag,
      description: inst.parameter,
      sourceDocumentId: pid.documentId,
      sourcePidId: pid.id,
      confidence: inst.confidence,
      verified,
      createdAt: now,
    });
  }

  for (const val of pid.valveTags) {
    const id = slugNodeId('Valve', val.tag);
    tagNodeMap.set(val.tag.toUpperCase(), id);
    nodes.push({
      id,
      label: `${val.tag} (${val.valveType})`,
      type: 'Valve',
      tag: val.tag,
      description: val.failPosition ? `Fail position: ${val.failPosition}` : undefined,
      sourceDocumentId: pid.documentId,
      sourcePidId: pid.id,
      confidence: val.confidence,
      verified,
      createdAt: now,
    });
  }

  for (const line of pid.pipingLines) {
    const id = slugNodeId('PipingLine', line.lineNumber);
    tagNodeMap.set(line.lineNumber.toUpperCase(), id);
    nodes.push({
      id,
      label: line.lineNumber,
      type: 'PipingLine',
      tag: line.lineNumber,
      description: [line.size, line.fluid, line.spec].filter(Boolean).join(' · '),
      sourceDocumentId: pid.documentId,
      sourcePidId: pid.id,
      confidence: pid.confidenceScore,
      verified,
      createdAt: now,
    });
  }

  const ensureNodeForTag = (rawTag: string): string => {
    const key = rawTag.trim().toUpperCase();
    const existing = tagNodeMap.get(key);
    if (existing) return existing;
    const id = slugNodeId('Component', rawTag);
    tagNodeMap.set(key, id);
    nodes.push({
      id,
      label: rawTag.trim(),
      type: 'Component',
      tag: rawTag.trim(),
      sourceDocumentId: pid.documentId,
      sourcePidId: pid.id,
      confidence: pid.confidenceScore * 0.9,
      verified,
      createdAt: now,
    });
    return id;
  };

  for (const conn of pid.processConnections) {
    if (!conn.fromTag || !conn.toTag) continue;
    const src = ensureNodeForTag(conn.fromTag);
    const dst = ensureNodeForTag(conn.toTag);
    edges.push({
      id: `edge-${crypto.randomUUID().slice(0, 8)}`,
      sourceId: src,
      targetId: dst,
      relation: conn.relation || 'FLOWS_TO',
      evidence: [conn.lineNumber, conn.medium, conn.flowDirection].filter(Boolean).join(' · '),
      sourceDocumentId: pid.documentId,
      sourcePidId: pid.id,
      confidence: conn.confidence,
      verified,
      createdAt: now,
    });
  }

  for (const loop of pid.controlLoops) {
    if (!loop.sensorTag || !loop.finalElementTag) continue;
    const sensorId = ensureNodeForTag(loop.sensorTag);
    const actuatorId = ensureNodeForTag(loop.finalElementTag);
    edges.push({
      id: `edge-${crypto.randomUUID().slice(0, 8)}`,
      sourceId: sensorId,
      targetId: actuatorId,
      relation: `CONTROLS_LOOP_${loop.loopId || 'PID'}`,
      evidence: `${loop.measuredVariable}: ${loop.description}`,
      sourceDocumentId: pid.documentId,
      sourcePidId: pid.id,
      confidence: pid.confidenceScore,
      verified,
      createdAt: now,
    });
  }

  return { nodes, edges };
}

export function queryKnowledgeGraphContext(params: {
  nodes: KnowledgeGraphNode[];
  edges: KnowledgeGraphEdge[];
  queryText: string;
  limit?: number;
}): { contextBlock: string; matchedNodeCount: number } {
  if (params.nodes.length === 0) {
    return { contextBlock: '', matchedNodeCount: 0 };
  }

  const qLower = params.queryText.toLowerCase();
  const tokens = qLower
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  const scoredNodes = params.nodes
    .map((node) => {
      const text = `${node.label} ${node.tag ?? ''} ${node.type} ${node.description ?? ''}`.toLowerCase();
      let score = 0;
      if (node.tag && qLower.includes(node.tag.toLowerCase())) score += 10;
      for (const tok of tokens) {
        if (text.includes(tok)) score += tok.includes('-') ? 4 : 1;
      }
      return { node, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, params.limit ?? 8);

  if (scoredNodes.length === 0) {
    return { contextBlock: '', matchedNodeCount: 0 };
  }

  const nodeMap = new Map(params.nodes.map((n) => [n.id, n]));
  const selectedIds = new Set(scoredNodes.map((s) => s.node.id));
  const relatedEdges = params.edges
    .filter((e) => selectedIds.has(e.sourceId) || selectedIds.has(e.targetId))
    .slice(0, 16);

  const lines: string[] = ['ENGINEERING KNOWLEDGE GRAPH CONTEXT:'];
  for (const { node } of scoredNodes) {
    lines.push(
      `- [${node.type}] ${node.label}${node.verified ? ' (Verified)' : ' (Unverified extraction)'}${node.description ? ` — ${node.description}` : ''}`
    );
  }
  for (const edge of relatedEdges) {
    const src = nodeMap.get(edge.sourceId);
    const dst = nodeMap.get(edge.targetId);
    if (src && dst) {
      lines.push(
        `  * ${src.tag || src.label} --[${edge.relation}]--> ${dst.tag || dst.label}${edge.evidence ? ` (${edge.evidence})` : ''}`
      );
    }
  }

  return {
    contextBlock: lines.join('\n'),
    matchedNodeCount: scoredNodes.length,
  };
}

export function exportKnowledgeGraphAsCypher(
  nodes: KnowledgeGraphNode[],
  edges: KnowledgeGraphEdge[]
): string {
  const esc = (v: string) => v.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const lines: string[] = ['// PALAPA Engineering Knowledge Graph (Neo4j-Compatible Cypher)'];
  for (const n of nodes) {
    const cypherLabel = n.type.replace(/[^A-Za-z0-9]/g, '');
    lines.push(
      `MERGE (n:${cypherLabel} {id: '${esc(n.id)}'}) SET n.label = '${esc(n.label)}', n.tag = '${esc(n.tag ?? '')}', n.confidence = ${n.confidence}, n.verified = ${n.verified};`
    );
  }
  for (const e of edges) {
    const relType = e.relation.toUpperCase().replace(/[^A-Z0-9_]/g, '_');
    lines.push(
      `MATCH (a {id: '${esc(e.sourceId)}'}), (b {id: '${esc(e.targetId)}'}) MERGE (a)-[:${relType} {confidence: ${e.confidence}, verified: ${e.verified}}]->(b);`
    );
  }
  return lines.join('\n');
}
