import { Type, type FunctionDeclaration } from '@google/genai';
import { queryKnowledgeGraphContext } from './knowledgeGraph.ts';
import { retrieveRelevantChunks } from './retrieval.ts';
import {
  retrieveSatriaDomainContext,
  runEngineeringCalculation,
  type EngineeringCalculationRequest,
} from './satriaKnowledge.ts';
import { workspaceStore } from './store.ts';
import type { PalapaSourceItem } from './types.ts';

const VALID_CALCULATORS = new Set<EngineeringCalculationRequest['calculatorId']>([
  'pump_hydraulic_power',
  'compressor_power_ratio',
  'heat_exchanger_lmtd',
  'pipe_velocity_reynolds',
  'electrical_3phase_power',
  'reliability_availability',
]);

export const PALAPA_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'run_engineering_calculator',
    description:
      'Execute a deterministic PALAPA/SATRIA engineering calculation. Use when the engineer asks for sizing, hydraulic power, compressor ratio/power, heat exchanger LMTD/duty, pipe velocity/Reynolds number, 3-phase motor power, or MTBF/MTTR/availability.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        calculatorId: {
          type: Type.STRING,
          description:
            'Must be one of: pump_hydraulic_power, compressor_power_ratio, heat_exchanger_lmtd, pipe_velocity_reynolds, electrical_3phase_power, reliability_availability',
        },
        inputs: {
          type: Type.OBJECT,
          description:
            'Numeric inputs matching the chosen calculator. pump_hydraulic_power: {flowM3h, headM, densityKgM3, pumpEfficiencyPct, motorEfficiencyPct}; compressor_power_ratio: {suctionBarA, dischargeBarA, flowNm3Min, isentropicExponent, isentropicEfficiencyPct, suctionTempC}; heat_exchanger_lmtd: {massFlowKgS, specificHeatKjKgK, hotInC, hotOutC, coldInC, coldOutC, overallU_W_m2K}; pipe_velocity_reynolds: {flowM3h, innerDiameterMm, kinematicViscosityCst}; electrical_3phase_power: {voltageV, currentA, powerFactor, efficiencyPct}; reliability_availability: {operatingHours, failureCount, totalDowntimeHours}.',
          properties: {
            flowM3h: { type: Type.NUMBER },
            headM: { type: Type.NUMBER },
            densityKgM3: { type: Type.NUMBER },
            pumpEfficiencyPct: { type: Type.NUMBER },
            motorEfficiencyPct: { type: Type.NUMBER },
            suctionBarA: { type: Type.NUMBER },
            dischargeBarA: { type: Type.NUMBER },
            flowNm3Min: { type: Type.NUMBER },
            isentropicExponent: { type: Type.NUMBER },
            isentropicEfficiencyPct: { type: Type.NUMBER },
            suctionTempC: { type: Type.NUMBER },
            massFlowKgS: { type: Type.NUMBER },
            specificHeatKjKgK: { type: Type.NUMBER },
            hotInC: { type: Type.NUMBER },
            hotOutC: { type: Type.NUMBER },
            coldInC: { type: Type.NUMBER },
            coldOutC: { type: Type.NUMBER },
            overallU_W_m2K: { type: Type.NUMBER },
            innerDiameterMm: { type: Type.NUMBER },
            kinematicViscosityCst: { type: Type.NUMBER },
            voltageV: { type: Type.NUMBER },
            currentA: { type: Type.NUMBER },
            powerFactor: { type: Type.NUMBER },
            efficiencyPct: { type: Type.NUMBER },
            operatingHours: { type: Type.NUMBER },
            failureCount: { type: Type.NUMBER },
            totalDowntimeHours: { type: Type.NUMBER },
          },
        },
      },
      required: ['calculatorId', 'inputs'],
    },
  },
  {
    name: 'search_engineering_knowledge',
    description:
      'Search the public PALAPA engineering knowledge base (uploaded manuals, standards, datasheets, SOPs) and SATRIA engineering reference catalog using a targeted technical query.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: 'Focused technical search query, equipment type, symptom, or standard.',
        },
        discipline: {
          type: Type.STRING,
          description: 'Optional engineering discipline name to prioritize.',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'query_asset_knowledge_graph',
    description:
      'Look up connected assets, failure modes, instruments, valves, or piping relationships in the PALAPA Engineering Knowledge Graph.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: 'Asset tag, component name, or process loop term.',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'inspect_authorized_enterprise_context',
    description:
      'Inspect the ephemeral request-scoped VALNUSA authorized_context JSON provided for the current enterprise request (asset telemetry, work orders, plant records). Never stores data in the public knowledge base.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        focusKey: {
          type: Type.STRING,
          description: 'Optional top-level key or topic to focus on within authorized_context.',
        },
      },
    },
  },
];

export interface PalapaToolExecutionOutcome {
  toolName: string;
  args: Record<string, unknown>;
  result: Record<string, unknown>;
  sources: PalapaSourceItem[];
}

export async function executePalapaToolCall(params: {
  name: string;
  args: Record<string, unknown>;
  authorizedContext?: Record<string, unknown>;
}): Promise<PalapaToolExecutionOutcome> {
  const { name, args, authorizedContext } = params;

  switch (name) {
    case 'run_engineering_calculator': {
      const calculatorId = String(args.calculatorId ?? '') as EngineeringCalculationRequest['calculatorId'];
      if (!VALID_CALCULATORS.has(calculatorId)) {
        return {
          toolName: name,
          args,
          result: { error: `Unknown calculatorId: ${calculatorId}` },
          sources: [],
        };
      }
      const rawInputs =
        args.inputs && typeof args.inputs === 'object' && !Array.isArray(args.inputs)
          ? (args.inputs as Record<string, unknown>)
          : {};
      const numericInputs: Record<string, number> = {};
      for (const [k, v] of Object.entries(rawInputs)) {
        if (typeof v === 'number' && Number.isFinite(v)) {
          numericInputs[k] = v;
        }
      }
      const calcResult = runEngineeringCalculation({
        calculatorId,
        inputs: numericInputs,
      });

      return {
        toolName: name,
        args,
        result: calcResult,
        sources: [
          {
            source_type: 'engineering_calculation',
            title: calcResult.title,
            reference_id: calcResult.calculatorId,
            excerpt: calcResult.outputs
              .map((o) => `${o.label}: ${o.value} ${o.unit}`)
              .join(' | '),
            relevance: 'Deterministic engineering calculation executed via PALAPA/SATRIA tool.',
          },
        ],
      };
    }

    case 'search_engineering_knowledge': {
      const query = typeof args.query === 'string' ? args.query.trim() : '';
      const discipline = typeof args.discipline === 'string' ? args.discipline.trim() : undefined;
      if (!query) {
        return {
          toolName: name,
          args,
          result: { error: 'query is required.' },
          sources: [],
        };
      }

      const publicDocs = workspaceStore.getDocuments();
      const { retrievedChunks, retrievalMode } = await retrieveRelevantChunks({
        documents: publicDocs,
        chunks: workspaceStore.getAllChunks(),
        queryText: query,
        maxChunks: 6,
        onEmbeddingsComputed: (map) => workspaceStore.updateChunkEmbeddings(map),
      });

      const satria = retrieveSatriaDomainContext({
        queryText: query,
        discipline,
      });

      const sources: PalapaSourceItem[] = [
        ...retrievedChunks.map((c) => ({
          source_type: 'knowledge_base' as const,
          title: c.documentName,
          reference_id: c.id,
          page_number: c.pageNumber,
          excerpt: c.text.slice(0, 240),
          relevance: `Hybrid RAG match (score ${c.score})`,
        })),
        ...satria.matchedStandards.map((std) => ({
          source_type: 'satria_reference' as const,
          title: std,
          reference_id: `satria:${std}`,
          relevance: 'Matched SATRIA engineering standards catalog.',
        })),
      ];

      return {
        toolName: name,
        args,
        result: {
          retrievalMode,
          knowledgeBaseChunks: retrievedChunks.map((c) => ({
            chunkId: c.id,
            documentId: c.documentId,
            documentName: c.documentName,
            pageNumber: c.pageNumber,
            score: c.score,
            text: c.text,
          })),
          satriaReference: satria.contextBlock || 'No additional SATRIA catalog matches.',
          matchedStandards: satria.matchedStandards,
        },
        sources,
      };
    }

    case 'query_asset_knowledge_graph': {
      const query = typeof args.query === 'string' ? args.query.trim() : '';
      if (!query) {
        return {
          toolName: name,
          args,
          result: { error: 'query is required.' },
          sources: [],
        };
      }
      const graph = workspaceStore.getKnowledgeGraph();
      const hit = queryKnowledgeGraphContext({
        nodes: graph.nodes,
        edges: graph.edges,
        queryText: query,
      });

      return {
        toolName: name,
        args,
        result: {
          matchedNodeCount: hit.matchedNodeCount,
          graphContext: hit.contextBlock || 'No matching entities in Knowledge Graph.',
        },
        sources:
          hit.matchedNodeCount > 0
            ? [
                {
                  source_type: 'knowledge_graph',
                  title: 'PALAPA Engineering Knowledge Graph',
                  reference_id: `kg-nodes:${hit.matchedNodeCount}`,
                  relevance: `Matched ${hit.matchedNodeCount} entity node(s) and connected relationships.`,
                },
              ]
            : [],
      };
    }

    case 'inspect_authorized_enterprise_context': {
      if (!authorizedContext) {
        return {
          toolName: name,
          args,
          result: {
            available: false,
            message: 'No authorized_context was supplied by a trusted VALNUSA backend for this request.',
          },
          sources: [],
        };
      }

      const focusKey = typeof args.focusKey === 'string' ? args.focusKey.trim() : '';
      const focused =
        focusKey && focusKey in authorizedContext
          ? { [focusKey]: authorizedContext[focusKey] }
          : authorizedContext;

      return {
        toolName: name,
        args,
        result: {
          available: true,
          scope: 'ephemeral_request_only',
          data: focused,
        },
        sources: [
          {
            source_type: 'authorized_context',
            title: focusKey
              ? `VALNUSA Authorized Enterprise Context (${focusKey})`
              : 'VALNUSA Authorized Enterprise Context',
            reference_id: focusKey || 'valnusa:authorized_context',
            relevance: 'Trusted VALNUSA enterprise operational/asset context provided for this request.',
          },
        ],
      };
    }

    default:
      return {
        toolName: name,
        args,
        result: { error: `Unsupported tool: ${name}` },
        sources: [],
      };
  }
}
