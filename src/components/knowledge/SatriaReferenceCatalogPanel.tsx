import { useEffect, useMemo, useState } from 'react';
import { BookOpen, Search, ShieldCheck } from 'lucide-react';
import { api } from '../../api';
import type { SatriaKnowledgeCatalog } from '../../types';

export function SatriaReferenceCatalogPanel() {
  const [catalog, setCatalog] = useState<SatriaKnowledgeCatalog | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [activeDomain, setActiveDomain] = useState<
    'disciplines' | 'equipment' | 'systems' | 'reliability' | 'automation' | 'tradeoffs' | 'standards'
  >('disciplines');

  useEffect(() => {
    api
      .getSatriaCatalog()
      .then((res) => setCatalog(res.catalog))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const q = search.trim().toLowerCase();

  const filteredDisciplines = useMemo(
    () =>
      (catalog?.disciplines ?? []).filter(
        (d) =>
          !q ||
          d.name.toLowerCase().includes(q) ||
          d.scope.toLowerCase().includes(q) ||
          d.keyMethods.some((m) => m.toLowerCase().includes(q))
      ),
    [catalog, q]
  );

  const filteredEquipment = useMemo(
    () =>
      (catalog?.equipmentClasses ?? []).filter(
        (e) =>
          !q ||
          e.name.toLowerCase().includes(q) ||
          e.category.toLowerCase().includes(q) ||
          e.commonFailureModes.some((f) => f.toLowerCase().includes(q)) ||
          e.standards.some((s) => s.toLowerCase().includes(q))
      ),
    [catalog, q]
  );

  const filteredSystems = useMemo(
    () =>
      (catalog?.industrialSystems ?? []).filter(
        (s) =>
          !q ||
          s.name.toLowerCase().includes(q) ||
          s.scope.toLowerCase().includes(q) ||
          s.criticalControls.some((c) => c.toLowerCase().includes(q))
      ),
    [catalog, q]
  );

  const filteredStandards = useMemo(
    () =>
      (catalog?.standardsRegistry ?? []).filter(
        (st) =>
          !q ||
          st.code.toLowerCase().includes(q) ||
          st.body.toLowerCase().includes(q) ||
          st.title.toLowerCase().includes(q) ||
          st.scope.toLowerCase().includes(q)
      ),
    [catalog, q]
  );

  return (
    <div className="space-y-5">
      <section className="rounded-lg border border-[#DCE4EC] bg-white p-5">
        <div className="flex flex-col gap-3 border-b border-[#DCE4EC] pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-[#142B50]">
              Multidisciplinary Engineering Reference &amp; Standards Registry
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Built-in PALAPA reference knowledge spanning 10 engineering disciplines, 14 industrial
              equipment classes, 9 plant systems, reliability frameworks, IIoT/SCADA diagnostics, and
              API/ASME/ISO/IEC/IEEE/NFPA/ISA codes.
            </p>
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter disciplines, equipment, or standards..."
              className="w-full rounded border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-[#2776B9] focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-1 rounded bg-slate-100 p-1">
          {[
            { id: 'disciplines', label: '10 Disciplines' },
            { id: 'equipment', label: '14 Equipment Classes' },
            { id: 'systems', label: '9 Industrial Systems' },
            { id: 'reliability', label: 'Reliability (FMEA/RCA/RCM)' },
            { id: 'automation', label: 'Automation & IIoT' },
            { id: 'tradeoffs', label: 'Tech Selection Tradeoffs' },
            { id: 'standards', label: 'Standards Registry' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveDomain(tab.id as typeof activeDomain)}
              className={`rounded px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                activeDomain === tab.id
                  ? 'bg-white text-[#142B50] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {loading ? (
        <div className="rounded-lg border border-[#DCE4EC] bg-white p-8 text-center text-xs text-slate-500">
          Loading industrial reference catalog...
        </div>
      ) : (
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {activeDomain === 'disciplines' &&
            filteredDisciplines.map((d) => (
              <div key={d.name} className="rounded-lg border border-[#DCE4EC] bg-white p-4">
                <div className="font-display text-sm font-semibold text-[#142B50]">{d.name}</div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{d.scope}</p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {d.keyMethods.map((m) => (
                    <span
                      key={m}
                      className="rounded border border-[#DCE4EC] bg-slate-50 px-2 py-0.5 text-[11px] text-slate-700"
                    >
                      {m}
                    </span>
                  ))}
                </div>
              </div>
            ))}

          {activeDomain === 'equipment' &&
            filteredEquipment.map((eq) => (
              <div key={eq.name} className="rounded-lg border border-[#DCE4EC] bg-white p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-display text-sm font-semibold text-[#142B50]">{eq.name}</div>
                  <span className="font-mono text-[11px] text-[#2776B9]">{eq.category}</span>
                </div>
                <div className="mt-2 space-y-1.5 text-xs text-slate-700">
                  <div>
                    <span className="font-semibold text-slate-900">Key Parameters: </span>
                    {eq.keyParameters.join(', ')}
                  </div>
                  <div>
                    <span className="font-semibold text-slate-900">Common Failure Modes: </span>
                    {eq.commonFailureModes.join(', ')}
                  </div>
                  <div>
                    <span className="font-semibold text-slate-900">Monitoring: </span>
                    {eq.monitoringMethods.join(', ')}
                  </div>
                  <div className="font-mono text-[11px] text-[#142B50]">
                    Ref Standards: {eq.standards.join(' · ')}
                  </div>
                </div>
              </div>
            ))}

          {activeDomain === 'systems' &&
            filteredSystems.map((sys) => (
              <div key={sys.name} className="rounded-lg border border-[#DCE4EC] bg-white p-4">
                <div className="font-display text-sm font-semibold text-[#142B50]">{sys.name}</div>
                <p className="mt-1 text-xs text-slate-600">{sys.scope}</p>
                <div className="mt-2.5 text-xs text-slate-700">
                  <span className="font-semibold text-slate-900">Critical Controls: </span>
                  {sys.criticalControls.join(' · ')}
                </div>
                <div className="mt-1 text-xs text-slate-700">
                  <span className="font-semibold text-slate-900">Efficiency Focus: </span>
                  {sys.efficiencyFocus.join(' · ')}
                </div>
              </div>
            ))}

          {activeDomain === 'reliability' &&
            (catalog?.reliabilityFrameworks ?? []).map((rf) => (
              <div key={rf.name} className="rounded-lg border border-[#DCE4EC] bg-white p-4">
                <div className="font-display text-sm font-semibold text-[#142B50]">{rf.name}</div>
                <p className="mt-1 text-xs text-slate-600">{rf.purpose}</p>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-slate-700">
                  {rf.deliverables.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            ))}

          {activeDomain === 'automation' &&
            (catalog?.automationAndDigital ?? []).map((au) => (
              <div key={au.layer} className="rounded-lg border border-[#DCE4EC] bg-white p-4">
                <div className="font-display text-sm font-semibold text-[#142B50]">{au.layer}</div>
                <div className="mt-2 text-xs text-slate-700">
                  <span className="font-semibold text-slate-900">Technologies: </span>
                  {au.technologies.join(' · ')}
                </div>
                <div className="mt-1.5 text-xs text-slate-700">
                  <span className="font-semibold text-slate-900">Diagnostic Focus: </span>
                  {au.diagnosticFocus.join(' · ')}
                </div>
              </div>
            ))}

          {activeDomain === 'tradeoffs' &&
            (catalog?.technologyDomains ?? []).map((td) => (
              <div key={td.domain} className="rounded-lg border border-[#DCE4EC] bg-white p-4">
                <div className="font-display text-sm font-semibold text-[#142B50]">{td.domain}</div>
                <div className="mt-2 text-xs text-slate-700">
                  <span className="font-semibold text-slate-900">Selection Criteria: </span>
                  {td.selectionCriteria.join(' · ')}
                </div>
                <div className="mt-1.5 text-xs text-slate-700">
                  <span className="font-semibold text-slate-900">Tradeoffs: </span>
                  {td.engineeringTradeoffs.join(' · ')}
                </div>
              </div>
            ))}

          {activeDomain === 'standards' && (
            <div className="space-y-3 md:col-span-2">
              <div className="flex items-start gap-2 rounded border border-[#DCE4EC] bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#2776B9]" />
                <span>
                  Standards are referenced at code/edition level only. Always verify exact governing
                  clause numbers and mandatory jurisdictional editions against official licensed code
                  documents.
                </span>
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {filteredStandards.map((st) => (
                  <div key={st.code} className="rounded-lg border border-[#DCE4EC] bg-white p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#142B50]">
                        <BookOpen className="h-3.5 w-3.5 text-[#2776B9]" />
                        {st.code}
                      </div>
                      <span className="font-mono text-[11px] text-slate-500">{st.body}</span>
                    </div>
                    <div className="mt-1 text-xs font-semibold text-slate-900">{st.title}</div>
                    <p className="mt-1 text-xs text-slate-600">{st.scope}</p>
                    <div className="mt-2 text-[11px] text-[#2776B9]">
                      {st.editionNote} · {st.requirementType}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
