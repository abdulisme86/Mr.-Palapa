import { useState } from 'react';
import { Calculator, Loader2, ShieldAlert } from 'lucide-react';
import { api } from '../../api';
import type { EngineeringCalculationResult } from '../../types';

type CalcId =
  | 'pump_hydraulic_power'
  | 'compressor_power_ratio'
  | 'heat_exchanger_lmtd'
  | 'pipe_velocity_reynolds'
  | 'electrical_3phase_power'
  | 'reliability_availability';

interface CalcDefinition {
  id: CalcId;
  title: string;
  discipline: string;
  fields: Array<{ key: string; label: string; defaultValue: number; step?: string }>;
}

const CALCULATORS: CalcDefinition[] = [
  {
    id: 'pump_hydraulic_power',
    title: 'Centrifugal Pump Power & Efficiency',
    discipline: 'Mechanical / Fluid',
    fields: [
      { key: 'flowM3h', label: 'Volumetric Flow (m³/h)', defaultValue: 50, step: '0.1' },
      { key: 'headM', label: 'Total Dynamic Head (m)', defaultValue: 40, step: '0.1' },
      { key: 'densityKgM3', label: 'Fluid Density (kg/m³)', defaultValue: 1000, step: '1' },
      { key: 'pumpEfficiencyPct', label: 'Pump Efficiency (%)', defaultValue: 72, step: '0.5' },
      { key: 'motorEfficiencyPct', label: 'Motor Efficiency (%)', defaultValue: 93, step: '0.5' },
    ],
  },
  {
    id: 'compressor_power_ratio',
    title: 'Compressor Pressure Ratio & Adiabatic Power',
    discipline: 'Mechanical / Process',
    fields: [
      { key: 'suctionBarA', label: 'Suction Pressure (bar a)', defaultValue: 1.013, step: '0.01' },
      { key: 'dischargeBarA', label: 'Discharge Pressure (bar a)', defaultValue: 8.0, step: '0.1' },
      { key: 'flowNm3Min', label: 'Inlet Flow (Nm³/min)', defaultValue: 12, step: '0.5' },
      { key: 'isentropicExponent', label: 'Gas Exponent k (cp/cv)', defaultValue: 1.4, step: '0.01' },
      { key: 'isentropicEfficiencyPct', label: 'Isentropic Eff (%)', defaultValue: 75, step: '0.5' },
      { key: 'suctionTempC', label: 'Suction Temp (°C)', defaultValue: 30, step: '1' },
    ],
  },
  {
    id: 'heat_exchanger_lmtd',
    title: 'Heat Exchanger Duty (Q) & LMTD',
    discipline: 'Process / Thermal',
    fields: [
      { key: 'massFlowKgS', label: 'Hot Mass Flow (kg/s)', defaultValue: 4.5, step: '0.1' },
      { key: 'specificHeatKjKgK', label: 'Cp (kJ/kg·K)', defaultValue: 4.184, step: '0.01' },
      { key: 'hotInC', label: 'Hot Inlet (°C)', defaultValue: 95, step: '0.5' },
      { key: 'hotOutC', label: 'Hot Outlet (°C)', defaultValue: 65, step: '0.5' },
      { key: 'coldInC', label: 'Cold Inlet (°C)', defaultValue: 30, step: '0.5' },
      { key: 'coldOutC', label: 'Cold Outlet (°C)', defaultValue: 52, step: '0.5' },
      { key: 'overallU_W_m2K', label: 'Overall U (W/m²·K)', defaultValue: 650, step: '10' },
    ],
  },
  {
    id: 'pipe_velocity_reynolds',
    title: 'Pipe Velocity & Reynolds Regime',
    discipline: 'Process / Piping',
    fields: [
      { key: 'flowM3h', label: 'Flow Rate (m³/h)', defaultValue: 60, step: '0.5' },
      { key: 'internalDiameterMm', label: 'Pipe ID (mm)', defaultValue: 102.3, step: '0.1' },
      { key: 'densityKgM3', label: 'Density (kg/m³)', defaultValue: 998, step: '1' },
      { key: 'viscosityCp', label: 'Dynamic Viscosity (cP)', defaultValue: 1.0, step: '0.1' },
    ],
  },
  {
    id: 'electrical_3phase_power',
    title: '3-Phase Power, kVA & Line Current',
    discipline: 'Electrical Engineering',
    fields: [
      { key: 'voltageV', label: 'Line Voltage (V)', defaultValue: 400, step: '1' },
      { key: 'currentA', label: 'Line Current (A)', defaultValue: 85, step: '0.5' },
      { key: 'powerFactor', label: 'Power Factor (cos φ)', defaultValue: 0.88, step: '0.01' },
    ],
  },
  {
    id: 'reliability_availability',
    title: 'Inherent Availability, MTBF & MTTR',
    discipline: 'Reliability / Maintenance',
    fields: [
      { key: 'operatingHours', label: 'Operating Hours (h)', defaultValue: 4320, step: '10' },
      { key: 'failureCount', label: 'Failure Events', defaultValue: 3, step: '1' },
      { key: 'totalDowntimeHours', label: 'Corrective Downtime (h)', defaultValue: 18, step: '0.5' },
    ],
  },
];

export function EngineeringCalculatorsPanel() {
  const [activeId, setActiveId] = useState<CalcId>('pump_hydraulic_power');
  const [inputs, setInputs] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {};
    CALCULATORS[0].fields.forEach((f) => {
      init[f.key] = f.defaultValue;
    });
    return init;
  });
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<EngineeringCalculationResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const activeDef = CALCULATORS.find((c) => c.id === activeId) ?? CALCULATORS[0];

  const handleSelectCalc = (id: CalcId) => {
    setActiveId(id);
    setResult(null);
    setError(null);
    const def = CALCULATORS.find((c) => c.id === id);
    if (def) {
      const next: Record<string, number> = {};
      def.fields.forEach((f) => {
        next[f.key] = f.defaultValue;
      });
      setInputs(next);
    }
  };

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    setRunning(true);
    setError(null);
    try {
      const res = await api.runEngineeringCalculation({
        calculatorId: activeId,
        inputs,
      });
      setResult(res.result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Calculation failed.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
      <aside className="space-y-2 rounded-lg border border-[#DCE4EC] bg-white p-4 xl:col-span-4">
        <div className="text-xs font-semibold text-[#142B50]">
          Deterministic Engineering Calculators
        </div>
        {CALCULATORS.map((calc) => (
          <button
            key={calc.id}
            type="button"
            onClick={() => handleSelectCalc(calc.id)}
            className={`w-full rounded border px-3 py-2.5 text-left text-xs transition-colors ${
              activeId === calc.id
                ? 'border-[#2776B9] bg-sky-50/40 text-[#142B50]'
                : 'border-[#DCE4EC] bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <div className="font-semibold">{calc.title}</div>
            <div className="mt-0.5 font-mono text-[11px] text-slate-500">{calc.discipline}</div>
          </button>
        ))}
      </aside>

      <section className="space-y-5 rounded-lg border border-[#DCE4EC] bg-white p-5 xl:col-span-8">
        <div className="border-b border-[#DCE4EC] pb-3">
          <div className="font-mono text-xs text-[#2776B9]">{activeDef.discipline}</div>
          <h2 className="mt-0.5 font-display text-lg font-semibold text-[#142B50]">
            {activeDef.title}
          </h2>
        </div>

        <form onSubmit={handleRun} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {activeDef.fields.map((field) => (
              <div key={field.key}>
                <label className="block text-xs font-medium text-slate-700">{field.label}</label>
                <input
                  type="number"
                  step={field.step ?? 'any'}
                  value={inputs[field.key] ?? field.defaultValue}
                  onChange={(e) =>
                    setInputs((prev) => ({ ...prev, [field.key]: Number(e.target.value) }))
                  }
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-[#2776B9] focus:outline-none"
                />
              </div>
            ))}
          </div>

          {error && (
            <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={running}
            className="inline-flex items-center gap-2 rounded bg-[#142B50] px-4 py-2 text-xs font-medium text-white hover:bg-[#2776B9] disabled:opacity-50"
          >
            {running ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#45DDF5]" />
            ) : (
              <Calculator className="h-4 w-4 text-[#45DDF5]" />
            )}
            Calculate Engineering Result
          </button>
        </form>

        {result && (
          <div className="space-y-4 border-t border-[#DCE4EC] pt-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {result.outputs.map((out) => (
                <div
                  key={out.label}
                  className="rounded border border-[#DCE4EC] bg-slate-50 p-3.5"
                >
                  <div className="text-xs font-medium text-slate-600">{out.label}</div>
                  <div className="mt-1 font-mono text-xl font-semibold text-[#142B50] tabular-nums">
                    {out.value}{' '}
                    <span className="text-xs font-normal text-[#2776B9]">{out.unit}</span>
                  </div>
                  <div className="mt-1 font-mono text-[10px] text-slate-500">{out.formula}</div>
                </div>
              ))}
            </div>

            <div className="space-y-1.5 text-xs text-slate-700">
              <div className="font-semibold text-[#142B50]">Engineering Guidance</div>
              <ul className="list-disc space-y-1 pl-4">
                {result.engineeringNotes.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            </div>

            <div className="flex items-start gap-2 rounded border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <span>{result.safetyDisclaimer}</span>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
