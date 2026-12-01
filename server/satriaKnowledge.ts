import type { EngineeringDiscipline } from './types.ts';

export interface SatriaKnowledgeCatalog {
  disciplines: Array<{
    name: EngineeringDiscipline;
    scope: string;
    keyMethods: string[];
  }>;
  equipmentClasses: Array<{
    name: string;
    category: string;
    keyParameters: string[];
    commonFailureModes: string[];
    monitoringMethods: string[];
    standards: string[];
  }>;
  industrialSystems: Array<{
    name: string;
    scope: string;
    criticalControls: string[];
    efficiencyFocus: string[];
  }>;
  reliabilityFrameworks: Array<{
    name: string;
    purpose: string;
    deliverables: string[];
  }>;
  automationAndDigital: Array<{
    layer: string;
    technologies: string[];
    diagnosticFocus: string[];
  }>;
  technologyDomains: Array<{
    domain: string;
    selectionCriteria: string[];
    engineeringTradeoffs: string[];
  }>;
  standardsRegistry: Array<{
    code: string;
    body: string;
    title: string;
    editionNote: string;
    scope: string;
    requirementType:
      | 'Mandatory when specified by code/jurisdiction'
      | 'Engineering Practice & Consensus Guideline';
  }>;
}

export const SATRIA_KNOWLEDGE_CATALOG: SatriaKnowledgeCatalog = {
  disciplines: [
    {
      name: 'Mechanical Engineering',
      scope: 'Rotating & static equipment integrity, tribology, seals, bearings, alignment, stress, and vibration.',
      keyMethods: ['Shaft/coupling alignment', 'Bearing L10 life & lubrication check', 'Thermal expansion & stress review'],
    },
    {
      name: 'Electrical Engineering',
      scope: 'LV/MV distribution, induction/synchronous motors, VFDs, switchgear, protection relays, grounding.',
      keyMethods: ['Load & power factor balance', 'Insulation resistance & winding thermal margin', 'Harmonic & VFD trip diagnostics'],
    },
    {
      name: 'Instrumentation Engineering',
      scope: 'Field transmitters (P, T, F, L), RTDs/thermocouples, control valves, loop calibration, SIS/SIL.',
      keyMethods: ['Zero/span calibration verification', 'Impulse line blockage check', 'Loop continuity & 4–20 mA scaling'],
    },
    {
      name: 'Chemical Engineering',
      scope: 'Reaction kinetics, mass/energy balance, corrosion chemistry, fluid properties, separation & scaling.',
      keyMethods: ['Mass & enthalpy balance', 'Corrosion/fouling mechanism screening', 'Chemical compatibility & safety limits'],
    },
    {
      name: 'Process Engineering',
      scope: 'PFD/P&ID synthesis, hydraulics, heat integration, bottleneck identification, relief/flare design.',
      keyMethods: ['System curve vs equipment curve matching', 'NPSHa vs NPSHr cavitation margin', 'Relief & interlock verification'],
    },
    {
      name: 'Industrial Engineering',
      scope: 'Throughput, OEE, bottleneck analysis, maintainability ergonomics, spare parts criticality.',
      keyMethods: ['OEE loss decomposition', 'Criticality & bottleneck ranking', 'MTBF/MTTR availability modeling'],
    },
    {
      name: 'Control Systems Engineering',
      scope: 'PID loop tuning, cascade/feedforward control, PLC/DCS logic, alarm management, interlocks.',
      keyMethods: ['Valve stiction & oscillation check', 'Interlock cause-and-effect audit', 'Alarm flood rationalization'],
    },
    {
      name: 'Energy Engineering',
      scope: 'Steam/compressed air efficiency, waste heat recovery, VFD pumping, boiler excess air & pinch.',
      keyMethods: ['Specific energy consumption (SEC)', 'Heat exchanger approach & fouling penalty', 'Air/steam leak quantification'],
    },
    {
      name: 'Civil & Structural Engineering',
      scope: 'Equipment foundations, anchor bolts, pipe racks, dynamic grouting, structural vibration resonance.',
      keyMethods: ['Foundation resonance & soft-foot check', 'Anchor bolt & grout integrity', 'Pipe support thermal load check'],
    },
    {
      name: 'Multidisciplinary Engineering',
      scope: 'Cross-domain root cause synthesis combining mechanical, process, electrical, and control interactions.',
      keyMethods: ['System-wide causal tree', 'Interface & P&ID dependency review', 'Risk-ranked verification planning'],
    },
  ],
  equipmentClasses: [
    {
      name: 'Pumps (Centrifugal & Positive Displacement)',
      category: 'Fluid Handling',
      keyParameters: ['Flow rate (Q)', 'Total Dynamic Head (TDH)', 'NPSHa vs NPSHr', 'Bearing housing temp', 'Seal flush pressure'],
      commonFailureModes: ['Cavitation / vapor lock', 'Mechanical seal leakage', 'Bearing wear / misalignment', 'Impeller erosion or blockage'],
      monitoringMethods: ['Vibration spectrum (1X/2X/vane pass)', 'Ultrasound cavitation check', 'Motor current & discharge pressure trend'],
      standards: ['API 610', 'ISO 5199', 'HI Hydraulic Institute'],
    },
    {
      name: 'Compressors (Rotary Screw, Centrifugal, Reciprocating)',
      category: 'Gas & Air Compression',
      keyParameters: ['Suction/discharge pressure', 'Stage & discharge temperature', 'Oil ΔP / separator ΔP', 'Vibration / rod drop'],
      commonFailureModes: ['High discharge temp / cooler fouling', 'Thermostatic bypass / valve fault', 'Ring/rider band or bearing wear', 'Surge / choke'],
      monitoringMethods: ['Discharge temp vs ambient delta', 'Oil analysis & ΔP monitoring', 'Vibration & thermography'],
      standards: ['API 617', 'API 618', 'API 619', 'ISO 1217'],
    },
    {
      name: 'Turbines (Steam & Gas)',
      category: 'Prime Movers',
      keyParameters: ['Inlet steam/gas P & T', 'Exhaust vacuum/pressure', 'Shaft radial/axial vibration', 'Bearing metal temp'],
      commonFailureModes: ['Blade fouling or erosion', 'Thrust bearing overload', 'Governor/trip valve sticking', 'Rotor imbalance'],
      monitoringMethods: ['Proximity probes (orbit/phase)', 'Lube oil varnish & wear debris', 'Stage efficiency tracking'],
      standards: ['API 611', 'API 612', 'API 670'],
    },
    {
      name: 'Motors & Generators',
      category: 'Electrical Rotating',
      keyParameters: ['Phase currents (A)', 'Stator winding temp (RTD)', 'Insulation resistance (MΩ)', 'Power factor & slip'],
      commonFailureModes: ['Stator turn/ground insulation breakdown', 'Rotor bar cracking', 'Bearing fluting (VFD shaft currents)', 'Phase unbalance'],
      monitoringMethods: ['Motor Current Signature Analysis (MCSA)', 'Infrared thermography', 'Vibration & PD testing'],
      standards: ['IEEE 43', 'IEC 60034', 'NEMA MG 1'],
    },
    {
      name: 'Gearboxes',
      category: 'Power Transmission',
      keyParameters: ['Oil sump temp', 'Gear mesh vibration', 'Oil viscosity & water/particle count', 'Backlash'],
      commonFailureModes: ['Tooth pitting/spalling', 'Gear tooth fracture', 'Bearing fatigue', 'Oil starvation / foaming'],
      monitoringMethods: ['High-frequency vibration & envelope', 'Ferrography & oil particle count', 'Thermography'],
      standards: ['AGMA 6013', 'API 613', 'ISO 6336'],
    },
    {
      name: 'Bearings (Rolling Element & Journal)',
      category: 'Mechanical Components',
      keyParameters: ['Bearing housing temperature', 'BPFO/BPFI/BSF/FTF frequencies', 'Oil film pressure & clearance'],
      commonFailureModes: ['Fatigue spalling', 'Improper lubrication / contamination', 'Misalignment / preload error', 'Electrical fluting'],
      monitoringMethods: ['Ultrasonic bearing friction', 'Envelope acceleration spectrum', 'Oil debris analysis'],
      standards: ['ISO 281', 'ISO 15243', 'API 670'],
    },
    {
      name: 'Fans & Blowers',
      category: 'Air & Gas Movement',
      keyParameters: ['Static/total pressure', 'Volumetric airflow', 'Motor amps', 'Blade/housing vibration'],
      commonFailureModes: ['Impeller dust buildup imbalance', 'Belt slip / tension loss', 'Aerodynamic stall', 'Bearing grease degradation'],
      monitoringMethods: ['1X imbalance spectrum', 'Strobe blade inspection', 'Amperage & damper position correlation'],
      standards: ['AMCA 210', 'API 673', 'ISO 14694'],
    },
    {
      name: 'Heat Exchangers (Shell & Tube, Plate, Air-Cooled)',
      category: 'Thermal Transfer',
      keyParameters: ['Hot/cold inlet & outlet temps', 'Tube/shell ΔP', 'Overall U-value / approach temp', 'LMTD'],
      commonFailureModes: ['Tube/fin fouling or scaling', 'Tube leak / cross-contamination', 'Baffle vibration / erosion', 'Bypass leakage'],
      monitoringMethods: ['Thermal duty & U-value trending', 'Differential pressure tracking', 'Infrared surface profiling'],
      standards: ['TEMA', 'ASME BPVC Sec VIII Div 1', 'API 660', 'API 661'],
    },
    {
      name: 'Boilers & Steam Generators',
      category: 'Thermal Utilities',
      keyParameters: ['Drum pressure & level', 'Flue gas O2/CO & stack temp', 'TDS / boiler water pH', 'Fuel-air ratio'],
      commonFailureModes: ['Waterside scale / overheating', 'Tube corrosion / pitting', 'Combustion instability', 'Safety valve weeping'],
      monitoringMethods: ['Stack gas & efficiency monitoring', 'Water chemistry trending', 'Thermography on refractory'],
      standards: ['ASME BPVC Sec I', 'NFPA 85', 'ASME CSD-1'],
    },
    {
      name: 'Pressure Vessels & Separators',
      category: 'Static Containment',
      keyParameters: ['MAWP & design temp', 'Operating P & T', 'Minimum wall thickness', 'Relief set pressure'],
      commonFailureModes: ['Internal corrosion / CUI (under insulation)', 'Weld fatigue cracking', 'Demister/coalescer plugging'],
      monitoringMethods: ['Ultrasonic thickness gauging (UT)', 'Acoustic emission / radiography', 'ΔP across internals'],
      standards: ['ASME BPVC Sec VIII', 'API 510', 'API 579-1'],
    },
    {
      name: 'Valves & Actuators (Control, Isolation, PSV)',
      category: 'Flow Control',
      keyParameters: ['Cv / flow characteristic', 'Command vs feedback (%)', 'Instrument air supply pressure', 'Seat leakage class'],
      commonFailureModes: ['Stem packing friction / stiction', 'Seat erosion / passing', 'Actuator diaphragm/solenoid leak', 'Positioner drift'],
      monitoringMethods: ['Valve signature / travel deviation', 'Ultrasound leak-by detection', 'Partial stroke testing'],
      standards: ['ISA-75 / IEC 60534', 'API 598', 'API 520 / 521'],
    },
    {
      name: 'Piping Systems',
      category: 'Fluid Transport',
      keyParameters: ['Line velocity (m/s)', 'Pressure drop (bar/100m)', 'Wall thickness', 'Thermal expansion movement'],
      commonFailureModes: ['Erosion-corrosion at elbows', 'Water hammer / slug flow', 'Pipe support failure / fatigue', 'CUI'],
      monitoringMethods: ['UT corrosion mapping', 'Thermography for dead-legs/traps', 'Vibration velocity survey'],
      standards: ['ASME B31.3', 'ASME B31.1', 'API 570'],
    },
    {
      name: 'Conveyors & Material Handling',
      category: 'Bulk & Unit Handling',
      keyParameters: ['Belt speed & motor torque', 'Tracking alignment', 'Idler bearing temp', 'Chain elongation'],
      commonFailureModes: ['Belt mistracking & edge wear', 'Seized idler rollers', 'Drive pulley lagging slip', 'Gearmotor overload'],
      monitoringMethods: ['Thermography along idlers', 'Motor current spike profiling', 'Ultrasound bearing checks'],
      standards: ['CEMA Standards', 'ISO 5048', 'ASME B20.1'],
    },
    {
      name: 'Industrial Production Machinery',
      category: 'Process & Discrete Assets',
      keyParameters: ['Cycle time', 'Hydraulic/pneumatic pressure', 'Spindle/drive load', 'Servo following error'],
      commonFailureModes: ['Hydraulic contamination / relief drift', 'Linear guide/ballscrew backlash', 'Sensor misalignment', 'Thermal drift'],
      monitoringMethods: ['Cycle-time & servo current analytics', 'Hydraulic oil cleanliness (ISO 4406)', 'Thermography'],
      standards: ['ISO 12100', 'IEC 60204-1', 'NFPA 79'],
    },
  ],
  industrialSystems: [
    {
      name: 'Fluid Handling & Pumping Systems',
      scope: 'Pumps, suction/discharge headers, control valves, strainers, and surge protection.',
      criticalControls: ['Minimum flow bypass', 'NPSH margin protection', 'Check valve slam prevention'],
      efficiencyFocus: ['Eliminate throttling losses via VFD', 'Trim oversized impellers', 'Balance parallel pump curves'],
    },
    {
      name: 'Steam & Condensate Systems',
      scope: 'Boilers, headers, PRVs, steam traps, condensate recovery, and deaerators.',
      criticalControls: ['Drum level 3-element control', 'Header pressure & superheat limits', 'PRV safety relief sizing'],
      efficiencyFocus: ['Steam trap ultrasound survey', 'Condensate return maximization', 'Insulation & flash steam recovery'],
    },
    {
      name: 'Cooling Water & Heat Rejection Systems',
      scope: 'Cooling towers, circulation pumps, plate/shell heat exchangers, and chemical dosing.',
      criticalControls: ['Approach temperature to wet-bulb', 'Langelier saturation index / biocide', 'Minimum tube velocity'],
      efficiencyFocus: ['Basin/fan VFD staging', 'Backwash & fouling duty monitoring', 'Blowdown heat/water recovery'],
    },
    {
      name: 'Compressed Air Systems',
      scope: 'Air compressors, aftercoolers, dryers, receivers, filtration, and distribution loops.',
      criticalControls: ['Airend discharge thermal trip', 'Dewpoint & filter ΔP', 'Receiver pressure band'],
      efficiencyFocus: ['Ultrasonic leak repair', 'Artificial demand pressure reduction', 'Heat-of-compression recovery'],
    },
    {
      name: 'Hydraulic Power Systems',
      scope: 'HPUs, variable displacement pumps, accumulators, proportional valves, and cylinders.',
      criticalControls: ['Fluid cleanliness (ISO 4406)', 'Oil reservoir temp (40–55 °C target band)', 'Relief & counterbalance safety'],
      efficiencyFocus: ['Load-sensing pump unloading', 'Internal leakage isolation', 'Cooler fouling control'],
    },
    {
      name: 'Pneumatic Control & Actuation Systems',
      scope: 'Instrument air headers, FRL units, air-operated valves, cylinders, and positioners.',
      criticalControls: ['Instrument air dewpoint (< -40 °C PDP)', 'Supply header pressure stability', 'Fail-safe spring return'],
      efficiencyFocus: ['Solenoid & fitting leak elimination', 'Correct tubing sizing for stroke speed'],
    },
    {
      name: 'Electrical Distribution & Drive Systems',
      scope: 'Transformers, MV/LV switchgear, MCCs, VFDs, UPS, and earthing networks.',
      criticalControls: ['Protective relay coordination', 'Arc-flash energy limits', 'Thermal margin on busbars/cables'],
      efficiencyFocus: ['Power factor correction', 'Harmonic mitigation (IEEE 519)', 'High-efficiency IE3/IE4 motor upgrades'],
    },
    {
      name: 'Process Control & Safety Instrumented Systems',
      scope: 'DCS/PLC controllers, PID loops, SCADA/HMI, SIS logic solvers, and interlocks.',
      criticalControls: ['Fail-safe architecture & proof testing', 'Alarm rationalization', 'Control loop anti-windup'],
      efficiencyFocus: ['Advanced regulatory / MPC stabilization', 'Eliminate oscillating valve hunting'],
    },
    {
      name: 'Industrial Utility & Wastewater Systems',
      scope: 'RO/demin water, WWTP aeration/clarifiers, nitrogen/chilled water plants.',
      criticalControls: ['TMP (transmembrane pressure) & SDI', 'DO/pH closed-loop control', 'Effluent compliance'],
      efficiencyFocus: ['Blower DO trim control', 'Membrane CIP scheduling on ΔP normalization'],
    },
  ],
  reliabilityFrameworks: [
    {
      name: 'Preventive & Condition-Based Maintenance (PM / CBM / PdM)',
      purpose: 'Transition from fixed calendar replacement to condition-triggered intervention using P-F interval monitoring.',
      deliverables: ['Condition indicator baselines', 'Inspection intervals', 'Early anomaly thresholds'],
    },
    {
      name: 'Failure Mode and Effects Analysis (FMEA / FMECA)',
      purpose: 'Systematically map component functions, failure modes, local/system effects, severity/occurrence/detection, and mitigations.',
      deliverables: ['Failure mode register', 'Criticality ranking', 'Detection & mitigation controls'],
    },
    {
      name: 'Reliability-Centered Maintenance (RCM)',
      purpose: 'Select the technically feasible and cost-effective maintenance strategy (On-condition, Scheduled restoration/discard, Failure-finding, Run-to-failure) per failure consequence.',
      deliverables: ['Function-failure matrix', 'Task selection decision tree', 'Safety/environmental task priority'],
    },
    {
      name: 'Root Cause Analysis (RCA — 5-Why / Fault Tree / Cause-and-Effect)',
      purpose: 'Separate physical, human, and latent systemic causes using verified evidence before locking corrective actions.',
      deliverables: ['Evidence-backed causal chain', 'Distinguishing verification tests', 'CAPA & recurrence prevention'],
    },
    {
      name: 'Asset Health, APM & Remaining Useful Life (RUL) Estimation',
      purpose: 'Combine vibration, thermography, oil, ultrasound, MCSA, and process KPIs to estimate degradation trajectory and maintenance window.',
      deliverables: ['Multi-sensor health assessment', 'Degradation trend & uncertainty bounds', 'Planned outage window'],
    },
  ],
  automationAndDigital: [
    {
      layer: 'Field Sensors & Smart Instrumentation',
      technologies: ['4–20 mA + HART', 'Foundation Fieldbus', 'PROFIBUS PA', 'WirelessHART', 'IO-Link'],
      diagnosticFocus: ['NAMUR NE 107 diagnostics', 'Sensor drift vs process change', 'Impulse/wiring loop faults'],
    },
    {
      layer: 'Control & Safety Layer (PLC / DCS / SIS)',
      technologies: ['PLC / PAC', 'Distributed Control Systems (DCS)', 'Safety PLC (IEC 61511)', 'PID / Cascade / Split-Range'],
      diagnosticFocus: ['Scan cycle / I/O module health', 'Interlock first-out tripping', 'Tuning oscillation vs valve stiction'],
    },
    {
      layer: 'Supervisory & Industrial Networking',
      technologies: ['SCADA / HMI', 'OPC UA', 'Modbus TCP/RTU', 'PROFINET', 'EtherNet/IP', 'MQTT Sparkplug B'],
      diagnosticFocus: ['Polling latency & packet loss', 'Historian tag compression gaps', 'OT network segmentation (IEC 62443)'],
    },
    {
      layer: 'Industrial Analytics, ML & Digital Twin',
      technologies: ['Time-series anomaly detection', 'Physics-informed models', 'Equipment Digital Twin', 'Predictive maintenance'],
      diagnosticFocus: ['Data quality & drift validation', 'Operating-regime normalization', 'Physics cross-check before alarm'],
    },
  ],
  technologyDomains: [
    {
      domain: 'Fluid Handling, Pumping & Flow Control Solutions',
      selectionCriteria: ['Fluid viscosity, solids, vapor pressure & corrosivity', 'Operating range vs Best Efficiency Point (BEP)', 'Leakage class & cavitation resistance'],
      engineeringTradeoffs: ['Centrifugal vs PD at high viscosity', 'Globe vs segmented ball/butterfly controllability', 'VFD vs control valve energy penalty'],
    },
    {
      domain: 'Heat Transfer, Thermal Management & Heat Tracing',
      selectionCriteria: ['Approach ΔT, fouling factor & cleanability', 'Thermal fluid / steam compatibility', 'Freeze protection vs process temperature maintenance'],
      engineeringTradeoffs: ['Gasketed plate (compact, high U) vs Shell & Tube (high P/T, rugged)', 'Self-regulating vs constant-wattage/mineral-insulated heat tracing'],
    },
    {
      domain: 'Filtration, Separation & Water/Wastewater Treatment',
      selectionCriteria: ['Target micron rating / beta ratio & dirt-holding capacity', 'Flux rate, TSS/TDS & fouling propensity', 'Backwash / CIP chemical compatibility'],
      engineeringTradeoffs: ['Bag/cartridge vs automatic self-cleaning strainers', 'UF/RO membrane capital/energy vs ion-exchange chemical regeneration'],
    },
    {
      domain: 'Energy Efficiency & Industrial Utilities Optimization',
      selectionCriteria: ['Baseline specific energy consumption (kWh/unit)', 'Part-load profile & turndown ratio', 'Lifecycle cost (CAPEX + 10-yr OPEX + maintenance)'],
      engineeringTradeoffs: ['VFD retrofit ROI on variable torque loads vs fixed-head static systems', 'Waste heat recovery pinch vs fouling maintenance burden'],
    },
  ],
  standardsRegistry: [
    {
      code: 'API 610 / ISO 13709',
      body: 'API / ISO',
      title: 'Centrifugal Pumps for Petroleum, Petrochemical and Natural Gas Industries',
      editionNote: '12th Ed. (verify project specification edition)',
      scope: 'Heavy-duty centrifugal pump design, NPSH, nozzle loads, vibration & testing.',
      requirementType: 'Engineering Practice & Consensus Guideline',
    },
    {
      code: 'API 617 / API 618 / API 619',
      body: 'API',
      title: 'Axial/Centrifugal, Reciprocating, and Rotary-Type Positive Displacement Compressors',
      editionNote: 'Verify active project edition',
      scope: 'Process & utility compressor mechanical design, protection, and testing.',
      requirementType: 'Engineering Practice & Consensus Guideline',
    },
    {
      code: 'API 670',
      body: 'API',
      title: 'Machinery Protection Systems',
      editionNote: '5th Ed. (verify site standard)',
      scope: 'Radial/axial shaft vibration, bearing temperature, overspeed trip instrumentation.',
      requirementType: 'Engineering Practice & Consensus Guideline',
    },
    {
      code: 'ASME BPVC Sec VIII Div 1 / API 510',
      body: 'ASME / API',
      title: 'Boiler & Pressure Vessel Code / Pressure Vessel Inspection Code',
      editionNote: '2023/2025 cycle — verify jurisdictional code year',
      scope: 'Pressure vessel design, MAWP, relief protection, and in-service fitness/inspection.',
      requirementType: 'Mandatory when specified by code/jurisdiction',
    },
    {
      code: 'ASME B31.3 / API 570',
      body: 'ASME / API',
      title: 'Process Piping Design & In-Service Piping Inspection',
      editionNote: 'Verify governing edition on project P&ID/line list',
      scope: 'Piping stress, wall thickness, flange ratings, corrosion inspection.',
      requirementType: 'Mandatory when specified by code/jurisdiction',
    },
    {
      code: 'ISO 20816 (formerly ISO 10816)',
      body: 'ISO',
      title: 'Mechanical Vibration — Measurement and Evaluation of Machine Vibration',
      editionNote: 'ISO 20816-1 / -3 (verify machine group)',
      scope: 'Broadband RMS vibration evaluation zones (A/B/C/D) for industrial machines.',
      requirementType: 'Engineering Practice & Consensus Guideline',
    },
    {
      code: 'ISO 14224',
      body: 'ISO',
      title: 'Collection and Exchange of Reliability and Maintenance Data for Equipment',
      editionNote: '3rd Ed.',
      scope: 'Standardized equipment taxonomy, failure modes, failure causes, and maintenance actions.',
      requirementType: 'Engineering Practice & Consensus Guideline',
    },
    {
      code: 'IEC 61511 / ISA-84',
      body: 'IEC / ISA',
      title: 'Functional Safety — Safety Instrumented Systems for the Process Industry Sector',
      editionNote: 'Ed. 2.0 (verify SIL verification basis)',
      scope: 'SIS lifecycle, SIL target verification, proof-test intervals, bypass governance.',
      requirementType: 'Mandatory when specified by code/jurisdiction',
    },
    {
      code: 'IEC 62443',
      body: 'IEC',
      title: 'Industrial Communication Networks — Network and System Security',
      editionNote: 'Multi-part series',
      scope: 'OT/ICS zones & conduits, PLC/DCS/SCADA cybersecurity.',
      requirementType: 'Engineering Practice & Consensus Guideline',
    },
    {
      code: 'NFPA 70 / NFPA 70E / IEEE 519',
      body: 'NFPA / IEEE',
      title: 'National Electrical Code, Workplace Electrical Safety & Harmonic Control',
      editionNote: 'Verify local electrical authority edition',
      scope: 'Electrical installation, arc-flash LOTO PPE, and VFD harmonic limits.',
      requirementType: 'Mandatory when specified by code/jurisdiction',
    },
    {
      code: 'ISA-5.1 / ISO 10628',
      body: 'ISA / ISO',
      title: 'Instrumentation Symbols and Identification & Flow Diagrams (PFD/P&ID)',
      editionNote: 'Verify plant CAD/P&ID legend standard',
      scope: 'Tag numbering conventions (FT, PT, TV, XV), symbol semantics, and diagram rules.',
      requirementType: 'Engineering Practice & Consensus Guideline',
    },
    {
      code: 'ASTM D4378 / ISO 4406',
      body: 'ASTM / ISO',
      title: 'In-Service Monitoring of Mineral Turbine/Lubricating Oils & Cleanliness Coding',
      editionNote: 'Verify lab test suite',
      scope: 'Lubricant viscosity, TAN, water content, wear metals, and particle cleanliness codes.',
      requirementType: 'Engineering Practice & Consensus Guideline',
    },
  ],
};

/**
 * Retrieves compact, traceable SATRIA domain context & standards relevant to an engineering query.
 * Explicitly labeled so Mr. Palapa never confuses general SATRIA reference knowledge with plant documents.
 */
export function retrieveSatriaDomainContext(params: {
  queryText: string;
  discipline?: string;
  equipmentCategory?: string;
}): {
  contextBlock: string;
  matchedStandards: string[];
  matchedEquipment: string[];
} {
  const haystack = `${params.queryText} ${params.discipline ?? ''} ${params.equipmentCategory ?? ''}`.toLowerCase();
  const tokens = haystack
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 3);

  const scoreItem = (text: string) => {
    const lower = text.toLowerCase();
    let score = 0;
    for (const tok of tokens) {
      if (lower.includes(tok)) score += 1;
    }
    return score;
  };

  const equipmentMatches = SATRIA_KNOWLEDGE_CATALOG.equipmentClasses
    .map((eq) => ({
      eq,
      score: scoreItem(`${eq.name} ${eq.category} ${eq.commonFailureModes.join(' ')} ${eq.keyParameters.join(' ')}`),
    }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((item) => item.eq);

  const systemMatches = SATRIA_KNOWLEDGE_CATALOG.industrialSystems
    .map((sys) => ({
      sys,
      score: scoreItem(`${sys.name} ${sys.scope} ${sys.criticalControls.join(' ')}`),
    }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 2)
    .map((item) => item.sys);

  const standardMatches = SATRIA_KNOWLEDGE_CATALOG.standardsRegistry
    .map((st) => ({
      st,
      score: scoreItem(`${st.code} ${st.title} ${st.scope}`),
    }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((item) => item.st);

  const lines: string[] = [];
  if (equipmentMatches.length > 0) {
    lines.push('SATRIA EQUIPMENT KNOWLEDGE REFERENCE:');
    for (const eq of equipmentMatches) {
      lines.push(
        `- ${eq.name} (${eq.category}): Key Params [${eq.keyParameters.join(', ')}] | Common Failure Modes [${eq.commonFailureModes.join(', ')}] | Condition Monitoring [${eq.monitoringMethods.join(', ')}] | Ref Standards [${eq.standards.join(', ')}]`
      );
    }
  }
  if (systemMatches.length > 0) {
    lines.push('SATRIA INDUSTRIAL SYSTEM REFERENCE:');
    for (const sys of systemMatches) {
      lines.push(
        `- ${sys.name}: ${sys.scope} Critical Controls: [${sys.criticalControls.join('; ')}]`
      );
    }
  }
  if (standardMatches.length > 0) {
    lines.push('APPLICABLE STANDARDS REGISTRY (DO NOT FABRICATE CLAUSES OR NUMERIC LIMITS):');
    for (const st of standardMatches) {
      lines.push(`- ${st.code} (${st.body} — ${st.editionNote}; ${st.requirementType}): ${st.scope}`);
    }
  }

  return {
    contextBlock: lines.join('\n'),
    matchedStandards: standardMatches.map((s) => s.code),
    matchedEquipment: equipmentMatches.map((e) => e.name),
  };
}

export interface EngineeringCalculationRequest {
  calculatorId:
    | 'pump_hydraulic_power'
    | 'compressor_power_ratio'
    | 'heat_exchanger_lmtd'
    | 'pipe_velocity_reynolds'
    | 'electrical_3phase_power'
    | 'reliability_availability';
  inputs: Record<string, number>;
}

export function runEngineeringCalculation(req: EngineeringCalculationRequest): {
  calculatorId: string;
  title: string;
  inputs: Record<string, number>;
  outputs: Array<{ label: string; value: number; unit: string; formula: string }>;
  engineeringNotes: string[];
  safetyDisclaimer: string;
} {
  const num = (key: string, fallback: number): number => {
    const val = Number(req.inputs?.[key]);
    return Number.isFinite(val) ? val : fallback;
  };

  switch (req.calculatorId) {
    case 'pump_hydraulic_power': {
      const flowM3h = Math.max(0.001, num('flowM3h', 50));
      const headM = Math.max(0.1, num('headM', 40));
      const densityKgM3 = Math.max(100, num('densityKgM3', 1000));
      const pumpEffPct = Math.min(100, Math.max(5, num('pumpEfficiencyPct', 72)));
      const motorEffPct = Math.min(100, Math.max(5, num('motorEfficiencyPct', 93)));

      const g = 9.81;
      const flowM3s = flowM3h / 3600;
      const hydraulicKw = (densityKgM3 * g * flowM3s * headM) / 1000;
      const shaftKw = hydraulicKw / (pumpEffPct / 100);
      const electricalKw = shaftKw / (motorEffPct / 100);

      return {
        calculatorId: req.calculatorId,
        title: 'Centrifugal Pump Hydraulic, Shaft & Electrical Power',
        inputs: { flowM3h, headM, densityKgM3, pumpEfficiencyPct: pumpEffPct, motorEfficiencyPct: motorEffPct },
        outputs: [
          { label: 'Hydraulic Power (Ph)', value: Number(hydraulicKw.toFixed(3)), unit: 'kW', formula: 'ρ · g · Q · H / 1000' },
          { label: 'Brake Shaft Power (Pb)', value: Number(shaftKw.toFixed(3)), unit: 'kW', formula: 'Ph / η_pump' },
          { label: 'Electrical Input Power', value: Number(electricalKw.toFixed(3)), unit: 'kW', formula: 'Pb / η_motor' },
        ],
        engineeringNotes: [
          'Verify NPSHa exceeds pump curve NPSHr by at least 0.5–1.0 m across max expected flow.',
          'Select motor nameplate rating with margin (typically 10–15% above end-of-curve shaft power per API 610 guidance).',
        ],
        safetyDisclaimer: 'Preliminary sizing estimate only. Confirm against certified OEM pump curve and fluid viscosity correction (HI standard).',
      };
    }
    case 'compressor_power_ratio': {
      const suctionBarA = Math.max(0.2, num('suctionBarA', 1.013));
      const dischargeBarA = Math.max(suctionBarA + 0.1, num('dischargeBarA', 8.0));
      const flowNm3Min = Math.max(0.1, num('flowNm3Min', 12));
      const k = Math.min(1.67, Math.max(1.05, num('isentropicExponent', 1.4)));
      const isentropicEffPct = Math.min(100, Math.max(20, num('isentropicEfficiencyPct', 75)));
      const suctionTempC = num('suctionTempC', 30);

      const pr = dischargeBarA / suctionBarA;
      const t1K = suctionTempC + 273.15;
      const t2IsentropicK = t1K * Math.pow(pr, (k - 1) / k);
      const t2ActualC = t1K + (t2IsentropicK - t1K) / (isentropicEffPct / 100) - 273.15;

      const qM3s = flowNm3Min / 60;
      const p1Pa = suctionBarA * 1e5;
      const isentropicKw =
        ((k / (k - 1)) * p1Pa * qM3s * (Math.pow(pr, (k - 1) / k) - 1)) / 1000;
      const actualShaftKw = isentropicKw / (isentropicEffPct / 100);

      return {
        calculatorId: req.calculatorId,
        title: 'Gas / Air Compressor Pressure Ratio & Adiabatic Power',
        inputs: { suctionBarA, dischargeBarA, flowNm3Min, isentropicExponent: k, isentropicEfficiencyPct: isentropicEffPct, suctionTempC },
        outputs: [
          { label: 'Compression Ratio (P2/P1)', value: Number(pr.toFixed(3)), unit: 'ratio', formula: 'P2_abs / P1_abs' },
          { label: 'Adiabatic Isentropic Power', value: Number(isentropicKw.toFixed(2)), unit: 'kW', formula: '(k/(k-1))·P1·Q·[(P2/P1)^((k-1)/k) - 1]' },
          { label: 'Estimated Shaft Power', value: Number(actualShaftKw.toFixed(2)), unit: 'kW', formula: 'P_isen / η_isen' },
          { label: 'Unintercooled Adiabatic Discharge Temp', value: Number(t2ActualC.toFixed(1)), unit: '°C', formula: 'T1 + (T1·(PR^((k-1)/k) - 1))/η_isen' },
        ],
        engineeringNotes: [
          'For oil-injected compressors, injected oil absorbs heat and lowers actual discharge temperature significantly below dry adiabatic gas temperature.',
          'Compression ratios > 4.0 per dry stage typically warrant intercooling to control thermal stress and lubricant degradation.',
        ],
        safetyDisclaimer: 'Ideal-gas single-stage approximation. Verify real gas compressibility (Z) and OEM thermal trip limits.',
      };
    }
    case 'heat_exchanger_lmtd': {
      const massFlowKgS = Math.max(0.01, num('massFlowKgS', 4.5));
      const specificHeatKjKgK = Math.max(0.2, num('specificHeatKjKgK', 4.184));
      const hotInC = num('hotInC', 95);
      const hotOutC = num('hotOutC', 65);
      const coldInC = num('coldInC', 30);
      const coldOutC = num('coldOutC', 52);
      const overallU = Math.max(10, num('overallU_W_m2K', 650));

      const dutyKw = Math.abs(massFlowKgS * specificHeatKjKgK * (hotInC - hotOutC));
      const dT1 = Math.max(0.1, hotInC - coldOutC);
      const dT2 = Math.max(0.1, hotOutC - coldInC);
      const lmtd =
        Math.abs(dT1 - dT2) < 0.05 ? dT1 : (dT1 - dT2) / Math.log(dT1 / dT2);
      const reqAreaM2 = (dutyKw * 1000) / (overallU * lmtd);

      return {
        calculatorId: req.calculatorId,
        title: 'Heat Exchanger Thermal Duty (Q) & Counter-Flow LMTD',
        inputs: { massFlowKgS, specificHeatKjKgK, hotInC, hotOutC, coldInC, coldOutC, overallU_W_m2K: overallU },
        outputs: [
          { label: 'Heat Duty (Q)', value: Number(dutyKw.toFixed(2)), unit: 'kW', formula: 'ṁ · Cp · |Th_in - Th_out|' },
          { label: 'Counter-Flow LMTD', value: Number(lmtd.toFixed(2)), unit: '°C', formula: '(ΔT1 - ΔT2) / ln(ΔT1 / ΔT2)' },
          { label: 'Estimated Heat Transfer Area', value: Number(reqAreaM2.toFixed(2)), unit: 'm²', formula: 'Q / (U · LMTD)' },
        ],
        engineeringNotes: [
          'If ΔT1 or ΔT2 approaches zero or turns negative, temperature cross exists and multi-pass LMTD correction factor F must be checked.',
          'Compare actual operating LMTD/U against clean design U-value to diagnose fouling degradation.',
        ],
        safetyDisclaimer: 'Assumes pure counter-flow and constant Cp. Apply TEMA F-factor for multi-pass shell-and-tube exchangers.',
      };
    }
    case 'pipe_velocity_reynolds': {
      const flowM3h = Math.max(0.01, num('flowM3h', 60));
      const innerDiameterMm = Math.max(5, num('innerDiameterMm', 102.3));
      const kinematicViscosityCst = Math.max(0.1, num('kinematicViscosityCst', 1.0));

      const dM = innerDiameterMm / 1000;
      const areaM2 = (Math.PI * dM * dM) / 4;
      const velocityMs = flowM3h / 3600 / areaM2;
      const nuM2s = kinematicViscosityCst * 1e-6;
      const reynolds = (velocityMs * dM) / nuM2s;

      return {
        calculatorId: req.calculatorId,
        title: 'Pipe Flow Velocity & Reynolds Number',
        inputs: { flowM3h, innerDiameterMm, kinematicViscosityCst },
        outputs: [
          { label: 'Internal Cross-Section Area', value: Number((areaM2 * 1e4).toFixed(2)), unit: 'cm²', formula: 'π · D² / 4' },
          { label: 'Mean Fluid Velocity', value: Number(velocityMs.toFixed(3)), unit: 'm/s', formula: 'Q / A' },
          { label: 'Reynolds Number (Re)', value: Number(reynolds.toFixed(0)), unit: 'dimensionless', formula: 'v · D / ν' },
        ],
        engineeringNotes: [
          reynolds < 2300
            ? 'Flow regime: Laminar (Re < 2,300).'
            : reynolds <= 4000
              ? 'Flow regime: Transitional (2,300 <= Re <= 4,000).'
              : 'Flow regime: Turbulent (Re > 4,000).',
          'Typical liquid pump suction target velocity is 0.6–1.5 m/s; discharge process lines typically 1.5–3.0 m/s to balance pressure drop vs erosion.',
        ],
        safetyDisclaimer: 'Incompressible Newtonian fluid assumption. Confirm erosion-corrosion velocity limits per ASME B31.3 / API RP 14E.',
      };
    }
    case 'electrical_3phase_power': {
      const voltageV = Math.max(10, num('voltageV', 400));
      const currentA = Math.max(0.1, num('currentA', 95));
      const powerFactor = Math.min(1, Math.max(0.1, num('powerFactor', 0.86)));
      const efficiencyPct = Math.min(100, Math.max(10, num('efficiencyPct', 94)));

      const apparentKva = (Math.sqrt(3) * voltageV * currentA) / 1000;
      const activeKw = apparentKva * powerFactor;
      const shaftKw = activeKw * (efficiencyPct / 100);

      return {
        calculatorId: req.calculatorId,
        title: 'Three-Phase AC Electrical & Motor Shaft Power',
        inputs: { voltageV, currentA, powerFactor, efficiencyPct },
        outputs: [
          { label: 'Apparent Power (S)', value: Number(apparentKva.toFixed(2)), unit: 'kVA', formula: '√3 · V_LL · I / 1000' },
          { label: 'Active Input Power (P)', value: Number(activeKw.toFixed(2)), unit: 'kW', formula: 'S · cos(φ)' },
          { label: 'Estimated Mechanical Output', value: Number(shaftKw.toFixed(2)), unit: 'kW', formula: 'P · η' },
        ],
        engineeringNotes: [
          'Check phase-to-phase current unbalance (< 2–3%) and terminal thermal signature per NFPA 70 / IEEE 43.',
        ],
        safetyDisclaimer: 'Balanced 3-phase sinusoidal load approximation. Account for VFD harmonic RMS current on drive outputs.',
      };
    }
    case 'reliability_availability': {
      const operatingHours = Math.max(1, num('operatingHours', 8760));
      const failureCount = Math.max(1, num('failureCount', 3));
      const totalDowntimeHours = Math.max(0, num('totalDowntimeHours', 36));

      const mtbf = (operatingHours - totalDowntimeHours) / failureCount;
      const mttr = totalDowntimeHours / failureCount;
      const availabilityPct = (mtbf / Math.max(0.001, mtbf + mttr)) * 100;
      const failureRatePer1000h = (failureCount / Math.max(1, operatingHours - totalDowntimeHours)) * 1000;

      return {
        calculatorId: req.calculatorId,
        title: 'Reliability Metrics (MTBF, MTTR, Inherent Availability)',
        inputs: { operatingHours, failureCount, totalDowntimeHours },
        outputs: [
          { label: 'Mean Time Between Failures (MTBF)', value: Number(mtbf.toFixed(1)), unit: 'hrs', formula: '(Total - Downtime) / Failures' },
          { label: 'Mean Time To Repair (MTTR)', value: Number(mttr.toFixed(2)), unit: 'hrs', formula: 'Downtime / Failures' },
          { label: 'Achieved Availability', value: Number(availabilityPct.toFixed(3)), unit: '%', formula: 'MTBF / (MTBF + MTTR) · 100' },
          { label: 'Failure Rate (λ)', value: Number(failureRatePer1000h.toFixed(3)), unit: 'per 1,000 hrs', formula: '(Failures / Uptime) · 1000' },
        ],
        engineeringNotes: [
          'Align failure definitions and repair-time boundaries with ISO 14224 taxonomy for fleet benchmarking.',
        ],
        safetyDisclaimer: 'Point-estimate operational metrics; exclude planned turnaround windows when computing unscheduled reliability.',
      };
    }
  }
}
