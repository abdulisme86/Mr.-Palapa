import { useMemo, useState } from 'react';
import { Download, GitFork, Loader2, RefreshCw, Trash2 } from 'lucide-react';
import { api } from '../../api';
import type {
  DocumentSummary,
  KnowledgeGraphEdge,
  KnowledgeGraphNode,
  KnowledgeNodeType,
} from '../../types';

interface KnowledgeGraphPanelProps {
  nodes: KnowledgeGraphNode[];
  edges: KnowledgeGraphEdge[];
  documents: DocumentSummary[];
  onGraphUpdated: () => void;
}

const NODE_TYPE_FILTERS: Array<'All' | KnowledgeNodeType> = [
  'All',
  'Equipment',
  'Instrument',
  'Valve',
  'PipingLine',
  'FailureMode',
  'RootCause',
  'CorrectiveAction',
  'Document',
];

function getNodeColor(type: KnowledgeNodeType): string {
  switch (type) {
    case 'Equipment':
    case 'Plant':
    case 'Process':
    case 'System':
      return '#142B50';
    case 'Instrument':
    case 'Valve':
      return '#2776B9';
    case 'PipingLine':
      return '#0E7490';
    case 'FailureMode':
    case 'RootCause':
      return '#B45309';
    case 'CorrectiveAction':
      return '#047857';
    default:
      return '#475569';
  }
}

export function KnowledgeGraphPanel({
  nodes,
  edges,
  documents,
  onGraphUpdated,
}: KnowledgeGraphPanelProps) {
  const [typeFilter, setTypeFilter] = useState<'All' | KnowledgeNodeType>('All');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedDocId, setSelectedDocId] = useState<string>('');
  const [extracting, setExtracting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const processedDocs = useMemo(
    () => documents.filter((d) => d.status === 'Processed'),
    [documents]
  );

  const filteredNodes = useMemo(() => {
    if (typeFilter === 'All') return nodes;
    return nodes.filter((n) => n.type === typeFilter);
  }, [nodes, typeFilter]);

  const visibleNodes = useMemo(() => filteredNodes.slice(0, 28), [filteredNodes]);

  const nodePositions = useMemo(() => {
    const map = new Map<string, { x: number; y: number }>();
    const count = visibleNodes.length;
    if (count === 0) return map;

    const width = 760;
    const height = 380;
    const cx = width / 2;
    const cy = height / 2;

    visibleNodes.forEach((node, idx) => {
      if (count === 1) {
        map.set(node.id, { x: cx, y: cy });
        return;
      }
      const ring = idx < 10 ? 0 : 1;
      const ringCount = ring === 0 ? Math.min(10, count) : Math.max(1, count - 10);
      const ringIdx = ring === 0 ? idx : idx - 10;
      const angle = (ringIdx / ringCount) * Math.PI * 2 - Math.PI / 2;
      const rx = ring === 0 ? 155 : 295;
      const ry = ring === 0 ? 95 : 150;
      map.set(node.id, {
        x: cx + rx * Math.cos(angle),
        y: cy + ry * Math.sin(angle),
      });
    });
    return map;
  }, [visibleNodes]);

  const visibleEdges = useMemo(
    () =>
      edges.filter((e) => nodePositions.has(e.sourceId) && nodePositions.has(e.targetId)),
    [edges, nodePositions]
  );

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedNodeId) ?? null,
    [nodes, selectedNodeId]
  );

  const selectedNodeEdges = useMemo(() => {
    if (!selectedNode) return [];
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    return edges
      .filter((e) => e.sourceId === selectedNode.id || e.targetId === selectedNode.id)
      .map((e) => ({
        edge: e,
        source: nodeMap.get(e.sourceId),
        target: nodeMap.get(e.targetId),
      }));
  }, [edges, nodes, selectedNode]);

  const handleExtractFromDoc = async () => {
    const targetDocId = selectedDocId || processedDocs[0]?.id;
    if (!targetDocId || extracting) return;
    setExtracting(true);
    setFeedback(null);
    try {
      const res = await api.extractKnowledgeGraphFromDocument(targetDocId);
      setFeedback(
        `Synced Knowledge Graph: +${res.addedNodes} entities, +${res.addedEdges} relationships.`
      );
      onGraphUpdated();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to extract Knowledge Graph entities.');
    } finally {
      setExtracting(false);
    }
  };

  const handleDeleteNode = async (id: string) => {
    setDeletingId(id);
    try {
      await api.deleteKnowledgeNode(id);
      if (selectedNodeId === id) setSelectedNodeId(null);
      onGraphUpdated();
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <section className="rounded-lg border border-[#DCE4EC] bg-white p-5">
        <div className="flex flex-col gap-4 border-b border-[#DCE4EC] pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-[#142B50]">
              Engineering Knowledge Graph
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Structured asset topology linking plants, systems, equipment tags, instruments,
              valves, failure modes, and verification checks across uploaded documents and analyses.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href="/api/knowledge-graph/export?format=json&download=1"
              className="inline-flex items-center gap-1.5 rounded border border-[#DCE4EC] bg-white px-3 py-1.5 text-xs font-medium text-[#142B50] hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5 text-[#2776B9]" />
              Export JSON
            </a>
            <a
              href="/api/knowledge-graph/export?format=cypher"
              className="inline-flex items-center gap-1.5 rounded border border-[#DCE4EC] bg-white px-3 py-1.5 text-xs font-medium text-[#142B50] hover:bg-slate-50 whitespace-nowrap"
            >
              <GitFork className="h-3.5 w-3.5 text-[#2776B9]" />
              Export Neo4j Cypher
            </a>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Select processed document to sync into Knowledge Graph"
              value={selectedDocId || processedDocs[0]?.id || ''}
              onChange={(e) => setSelectedDocId(e.target.value)}
              disabled={processedDocs.length === 0}
              className="max-w-xs rounded border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-[#2776B9] focus:outline-none disabled:opacity-50"
            >
              {processedDocs.length === 0 ? (
                <option value="">No processed documents available</option>
              ) : (
                processedDocs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.collection})
                  </option>
                ))
              )}
            </select>

            <button
              type="button"
              disabled={processedDocs.length === 0 || extracting}
              onClick={handleExtractFromDoc}
              className="inline-flex items-center gap-1.5 rounded bg-[#142B50] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2776B9] disabled:opacity-45 whitespace-nowrap"
            >
              {extracting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#45DDF5]" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5 text-[#45DDF5]" />
              )}
              Sync Document to Graph
            </button>
          </div>

          <div className="font-mono text-xs text-slate-600 tabular-nums">
            {nodes.length} entities · {edges.length} relationships
          </div>
        </div>

        {feedback && (
          <div className="mt-3 rounded border border-[#DCE4EC] bg-slate-50 px-3 py-2 text-xs text-[#142B50]">
            {feedback}
          </div>
        )}

        <div className="mt-4 flex flex-wrap gap-1 rounded bg-slate-100 p-1">
          {NODE_TYPE_FILTERS.map((tf) => (
            <button
              key={tf}
              type="button"
              onClick={() => setTypeFilter(tf)}
              className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                typeFilter === tf
                  ? 'bg-white text-[#142B50] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tf}
            </button>
          ))}
        </div>
      </section>

      {nodes.length === 0 ? (
        <section className="rounded-lg border border-[#DCE4EC] bg-white p-8 text-center">
          <div className="text-sm font-semibold text-[#142B50]">No Knowledge Graph entities yet</div>
          <p className="mx-auto mt-1 max-w-xl text-xs text-slate-600">
            Upload technical documents, run P&ID extraction, or complete an Engineering Analysis to
            populate plant equipment, instruments, failure modes, and technical relationships here.
          </p>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          {/* Interactive SVG Graph Topology */}
          <section className="rounded-lg border border-[#DCE4EC] bg-white p-4 xl:col-span-7">
            <div className="mb-2 flex items-center justify-between text-xs text-slate-500">
              <span>Interactive Topology Preview (showing up to {visibleNodes.length} nodes)</span>
              <span>Click any node to inspect links</span>
            </div>

            <div className="overflow-x-auto rounded border border-[#DCE4EC] bg-slate-50">
              <svg viewBox="0 0 760 380" className="h-[360px] w-full min-w-[540px]">
                <defs>
                  <marker
                    id="palapa-kg-arrow"
                    markerWidth="8"
                    markerHeight="8"
                    refX="18"
                    refY="3"
                    orient="auto"
                  >
                    <path d="M0,0 L0,6 L7,3 z" fill="#2776B9" />
                  </marker>
                </defs>

                {visibleEdges.map((edge) => {
                  const src = nodePositions.get(edge.sourceId);
                  const dst = nodePositions.get(edge.targetId);
                  if (!src || !dst) return null;
                  const isHighlighted =
                    selectedNodeId === edge.sourceId || selectedNodeId === edge.targetId;
                  return (
                    <g key={edge.id}>
                      <line
                        x1={src.x}
                        y1={src.y}
                        x2={dst.x}
                        y2={dst.y}
                        stroke={isHighlighted ? '#45DDF5' : '#94A3B8'}
                        strokeWidth={isHighlighted ? 2 : 1.1}
                        strokeDasharray={edge.verified ? undefined : '4 3'}
                        markerEnd="url(#palapa-kg-arrow)"
                      />
                    </g>
                  );
                })}

                {visibleNodes.map((node) => {
                  const pos = nodePositions.get(node.id);
                  if (!pos) return null;
                  const isSelected = selectedNodeId === node.id;
                  const color = getNodeColor(node.type);
                  const shortLabel =
                    node.tag || (node.label.length > 18 ? `${node.label.slice(0, 16)}…` : node.label);
                  return (
                    <g
                      key={node.id}
                      transform={`translate(${pos.x}, ${pos.y})`}
                      onClick={() => setSelectedNodeId(node.id)}
                      className="cursor-pointer"
                    >
                      <rect
                        x={-54}
                        y={-15}
                        width={108}
                        height={30}
                        rx={4}
                        fill={isSelected ? '#142B50' : '#FFFFFF'}
                        stroke={isSelected ? '#45DDF5' : color}
                        strokeWidth={isSelected ? 2 : 1.4}
                      />
                      <text
                        x={0}
                        y={-2}
                        textAnchor="middle"
                        fontSize="8.5"
                        fontWeight="600"
                        fill={isSelected ? '#45DDF5' : color}
                      >
                        {node.type}
                      </text>
                      <text
                        x={0}
                        y={9}
                        textAnchor="middle"
                        fontSize="9.5"
                        fontWeight="500"
                        fill={isSelected ? '#FFFFFF' : '#0F172A'}
                      >
                        {shortLabel}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </section>

          {/* Inspector & Entity Table */}
          <section className="flex flex-col gap-4 rounded-lg border border-[#DCE4EC] bg-white p-4 xl:col-span-5">
            {selectedNode ? (
              <div className="space-y-3 border-b border-[#DCE4EC] pb-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-[11px] font-semibold text-[#2776B9]">
                      {selectedNode.type} · {selectedNode.verified ? 'Verified' : 'Extracted (Review)'}
                    </div>
                    <h3 className="font-display text-sm font-semibold text-[#142B50]">
                      {selectedNode.label}
                    </h3>
                  </div>
                  <button
                    type="button"
                    disabled={deletingId === selectedNode.id}
                    onClick={() => handleDeleteNode(selectedNode.id)}
                    className="rounded border border-[#DCE4EC] p-1.5 text-slate-500 hover:border-red-200 hover:text-red-700"
                    title="Remove entity from Knowledge Graph"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                {selectedNode.description && (
                  <p className="text-xs text-slate-700">{selectedNode.description}</p>
                )}

                <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                  Confidence: {Math.round(selectedNode.confidence * 100)}%
                  {selectedNode.tag ? ` · Tag: ${selectedNode.tag}` : ''}
                </div>

                <div className="space-y-1">
                  <div className="text-xs font-semibold text-slate-700">
                    Connected Relationships ({selectedNodeEdges.length})
                  </div>
                  {selectedNodeEdges.length === 0 ? (
                    <div className="text-xs text-slate-500">No linked edges recorded yet.</div>
                  ) : (
                    <div className="max-h-36 space-y-1 overflow-y-auto">
                      {selectedNodeEdges.map(({ edge, source, target }) => (
                        <div
                          key={edge.id}
                          className="rounded border border-[#DCE4EC] bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-700"
                        >
                          <span className="font-medium text-[#142B50]">
                            {source?.tag || source?.label || edge.sourceId}
                          </span>{' '}
                          <span className="font-mono text-[#2776B9]">—[{edge.relation}]→</span>{' '}
                          <span className="font-medium text-[#142B50]">
                            {target?.tag || target?.label || edge.targetId}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded border border-[#DCE4EC] bg-slate-50 px-3 py-2.5 text-xs text-slate-600">
                Select an entity from the graph or list below to inspect properties and links.
              </div>
            )}

            <div className="max-h-60 space-y-1.5 overflow-y-auto">
              {filteredNodes.map((node) => (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => setSelectedNodeId(node.id)}
                  className={`flex w-full items-center justify-between gap-2 rounded border px-3 py-2 text-left text-xs transition-colors ${
                    selectedNodeId === node.id
                      ? 'border-[#2776B9] bg-sky-50/40 text-[#142B50]'
                      : 'border-[#DCE4EC] bg-white text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium">{node.label}</div>
                    <div className="font-mono text-[11px] text-slate-500">
                      {node.type} · {node.verified ? 'Verified' : 'Unverified'}
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-slate-500 tabular-nums shrink-0">
                    {Math.round(node.confidence * 100)}%
                  </span>
                </button>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
