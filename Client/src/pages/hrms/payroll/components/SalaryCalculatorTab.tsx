import React, { useState, useMemo } from 'react';

function numberToWords(num: number): string {
  const a = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const n = Math.floor(Math.max(0, num));
  if (n === 0) return 'Zero Rupees Only';

  function inWords(val: number): string {
    if (val < 20) return a[val];
    if (val < 100) return b[Math.floor(val / 10)] + (val % 10 !== 0 ? ' ' + a[val % 10] : '');
    if (val < 1000) return a[Math.floor(val / 100)] + ' Hundred' + (val % 100 !== 0 ? ' ' + inWords(val % 100) : '');
    if (val < 100000) return inWords(Math.floor(val / 1000)) + ' Thousand' + (val % 1000 !== 0 ? ' ' + inWords(val % 1000) : '');
    if (val < 10000000) return inWords(Math.floor(val / 100000)) + ' Lakh' + (val % 100000 !== 0 ? ' ' + inWords(val % 100000) : '');
    return inWords(Math.floor(val / 10000000)) + ' Crore' + (val % 10000000 !== 0 ? ' ' + inWords(val % 10000000) : '');
  }

  return inWords(n) + ' Rupees Only';
}

export const SalaryCalculatorTab: React.FC = () => {
  const [inputMode, setInputMode] = useState<'annual_ctc' | 'monthly_gross'>('annual_ctc');
  const [amount, setAmount] = useState<number>(600000); // 6 LPA default

  // Structure distribution percentages
  const [basicPct, setBasicPct] = useState<number>(50);
  const [hraPct, setHraPct] = useState<number>(40); // 40% of Basic
  const [conveyance, setConveyance] = useState<number>(1600);
  const [medical, setMedical] = useState<number>(1250);

  // Statutory options
  const [pfEnabled, setPfEnabled] = useState<boolean>(true);
  const [capPfAt15k, setCapPfAt15k] = useState<boolean>(true);
  const [esiEnabled, setEsiEnabled] = useState<boolean>(false);
  const [professionalTax, setProfessionalTax] = useState<number>(200);
  const [gratuityEnabled, setGratuityEnabled] = useState<boolean>(true);

  // Attendance pro-rata options
  const [totalCalendarDays, setTotalCalendarDays] = useState<number>(30);
  const [presentDays, setPresentDays] = useState<number>(30);
  const [paidLeaves, setPaidLeaves] = useState<number>(0);

  // Live calculation
  const calculation = useMemo(() => {
    let monthlyGross = 0;
    let annualCtc = 0;

    if (inputMode === 'annual_ctc') {
      annualCtc = amount;
      // Estimate monthly gross from CTC: CTC includes ER PF & Gratuity
      // If ER PF = 12% of basic and Basic = 50% CTC/Gross, Gratuity = 4.81% of basic
      const erCostMultiplier = 1 + (pfEnabled ? 0.06 : 0) + (gratuityEnabled ? 0.024 : 0);
      monthlyGross = Math.round((annualCtc / 12) / erCostMultiplier);
    } else {
      monthlyGross = amount;
    }

    // Attendance factor
    const effectivePaidDays = Math.min(totalCalendarDays, presentDays + paidLeaves);
    const attendanceFactor = totalCalendarDays > 0 ? effectivePaidDays / totalCalendarDays : 1;
    const unpaidDays = Math.max(0, totalCalendarDays - effectivePaidDays);

    // Earnings Breakdown
    const baseBasic = Math.round(monthlyGross * (basicPct / 100));
    const baseHra = Math.round(baseBasic * (hraPct / 100));
    const baseConveyance = conveyance;
    const baseMedical = medical;
    const baseSpecial = Math.max(0, monthlyGross - (baseBasic + baseHra + baseConveyance + baseMedical));

    // Actual pro-rated earnings based on attendance
    const earnedBasic = Math.round(baseBasic * attendanceFactor);
    const earnedHra = Math.round(baseHra * attendanceFactor);
    const earnedConveyance = Math.round(baseConveyance * attendanceFactor);
    const earnedMedical = Math.round(baseMedical * attendanceFactor);
    const earnedSpecial = Math.round(baseSpecial * attendanceFactor);

    const fullMonthlyGross = baseBasic + baseHra + baseConveyance + baseMedical + baseSpecial;
    const earnedGrossSalary = earnedBasic + earnedHra + earnedConveyance + earnedMedical + earnedSpecial;
    const lopDeduction = fullMonthlyGross - earnedGrossSalary;

    // Deductions
    // Employee PF: 12% of Basic, capped at 15,000 wage ceiling if enabled
    let pfEeWage = earnedBasic;
    if (capPfAt15k && pfEeWage > 15000) {
      pfEeWage = 15000;
    }
    const epfEmployee = pfEnabled ? Math.round(pfEeWage * 0.12) : 0;

    // ESI Employee: 0.75% if Gross <= 21,000
    const esiApplicable = esiEnabled || earnedGrossSalary <= 21000;
    const esiEmployee = esiApplicable && earnedGrossSalary <= 21000 ? Math.round(earnedGrossSalary * 0.0075) : 0;

    // Professional Tax
    const pt = professionalTax;

    const totalEmployeeDeductions = epfEmployee + esiEmployee + pt;

    // Net Take-Home (In-Hand)
    const netInHandMonthly = Math.max(0, earnedGrossSalary - totalEmployeeDeductions);
    const netInHandAnnual = netInHandMonthly * 12;

    // Employer Contributions
    const epfEmployer = pfEnabled ? Math.round(pfEeWage * 0.12) : 0;
    const esiEmployer = esiApplicable && earnedGrossSalary <= 21000 ? Math.round(earnedGrossSalary * 0.0325) : 0;
    const gratuity = gratuityEnabled ? Math.round(earnedBasic * 0.0481) : 0;

    const totalEmployerCost = epfEmployer + esiEmployer + gratuity;
    const calculatedMonthlyCtc = earnedGrossSalary + totalEmployerCost;
    const calculatedAnnualCtc = calculatedMonthlyCtc * 12;

    return {
      fullMonthlyGross,
      earnedGrossSalary,
      lopDeduction,
      unpaidDays,
      earnedBasic,
      earnedHra,
      earnedConveyance,
      earnedMedical,
      earnedSpecial,
      epfEmployee,
      esiEmployee,
      pt,
      totalEmployeeDeductions,
      netInHandMonthly,
      netInHandAnnual,
      epfEmployer,
      esiEmployer,
      gratuity,
      totalEmployerCost,
      calculatedMonthlyCtc,
      calculatedAnnualCtc,
      netInWords: numberToWords(netInHandMonthly),
    };
  }, [
    inputMode,
    amount,
    basicPct,
    hraPct,
    conveyance,
    medical,
    pfEnabled,
    capPfAt15k,
    esiEnabled,
    professionalTax,
    gratuityEnabled,
    totalCalendarDays,
    presentDays,
    paidLeaves,
  ]);

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Highlight In-Hand Banner */}
      <div className="bg-gradient-to-br from-emerald-600 via-teal-700 to-teal-800 rounded-2xl p-6 text-white shadow-xl relative overflow-hidden">
        <div className="absolute right-0 top-0 bottom-0 opacity-10 flex items-center pr-8 pointer-events-none">
          <i className="fas fa-calculator text-9xl" />
        </div>

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 text-white text-xs font-semibold backdrop-blur-sm">
              <i className="fas fa-wallet" />
              <span>Net Take-Home Salary (In-Hand)</span>
            </span>
            <div className="flex items-baseline gap-2 pt-2">
              <span className="text-4xl sm:text-5xl font-black tracking-tight">
                ₹{calculation.netInHandMonthly.toLocaleString()}
              </span>
              <span className="text-white/80 text-sm font-semibold">/ month</span>
            </div>
            <p className="text-emerald-100 text-xs italic font-medium pt-1">
              {calculation.netInWords}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 shrink-0">
            <div className="p-3 rounded-xl bg-white/10 backdrop-blur-sm border border-white/15">
              <span className="text-emerald-100 text-[11px] font-medium block">Annual In-Hand</span>
              <span className="text-lg font-bold text-white block mt-0.5">
                ₹{calculation.netInHandAnnual.toLocaleString()}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-white/10 backdrop-blur-sm border border-white/15">
              <span className="text-emerald-100 text-[11px] font-medium block">Total Deductions</span>
              <span className="text-lg font-bold text-rose-200 block mt-0.5">
                -₹{calculation.totalEmployeeDeductions.toLocaleString()}
              </span>
            </div>
          </div>
        </div>

        {/* Proportional Equalizer Bar */}
        <div className="mt-6 pt-4 border-t border-white/15">
          <div className="flex items-center justify-between text-xs font-medium mb-1.5 text-emerald-100">
            <span>Take-Home Pay ({( (calculation.netInHandMonthly / (calculation.earnedGrossSalary || 1)) * 100 ).toFixed(1)}%)</span>
            <span>Deductions ({((calculation.totalEmployeeDeductions / (calculation.earnedGrossSalary || 1)) * 100).toFixed(1)}%)</span>
          </div>
          <div className="w-full h-3 bg-white/20 rounded-full overflow-hidden flex p-0.5 gap-0.5">
            <div
              className="bg-white rounded-full transition-all duration-300"
              style={{
                width: `${Math.min(100, Math.max(0, (calculation.netInHandMonthly / (calculation.earnedGrossSalary || 1)) * 100))}%`,
              }}
            />
            <div
              className="bg-rose-400 rounded-full transition-all duration-300"
              style={{
                width: `${Math.min(100, Math.max(0, (calculation.totalEmployeeDeductions / (calculation.earnedGrossSalary || 1)) * 100))}%`,
              }}
            />
          </div>
        </div>
      </div>

      {/* Main Grid: Inputs vs Itemized Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Controls Column */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white rounded-xl border border-neutral-200/80 p-5 shadow-sm space-y-4">
            <h3 className="text-sm font-bold text-neutral-900 flex items-center gap-2">
              <i className="fas fa-sliders text-primary" />
              <span>Compensation Inputs</span>
            </h3>

            {/* Mode switch */}
            <div className="grid grid-cols-2 gap-2 p-1 bg-neutral-100 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setInputMode('annual_ctc');
                  setAmount(600000);
                }}
                className={`py-1.5 px-3 text-xs font-semibold rounded-lg transition-all ${
                  inputMode === 'annual_ctc'
                    ? 'bg-white text-neutral-900 shadow-sm'
                    : 'text-neutral-500 hover:text-neutral-900'
                }`}
              >
                Annual CTC (₹/Year)
              </button>
              <button
                type="button"
                onClick={() => {
                  setInputMode('monthly_gross');
                  setAmount(50000);
                }}
                className={`py-1.5 px-3 text-xs font-semibold rounded-lg transition-all ${
                  inputMode === 'monthly_gross'
                    ? 'bg-white text-neutral-900 shadow-sm'
                    : 'text-neutral-500 hover:text-neutral-900'
                }`}
              >
                Monthly Gross (₹/Mo)
              </button>
            </div>

            {/* Salary Amount Input */}
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                {inputMode === 'annual_ctc' ? 'Annual CTC Amount (₹)' : 'Monthly Gross Amount (₹)'}
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 font-bold text-sm">₹</span>
                <input
                  type="number"
                  min="0"
                  step="500"
                  value={amount}
                  onChange={(e) => setAmount(Math.max(0, parseFloat(e.target.value) || 0))}
                  className="w-full pl-8 pr-3 py-2 text-sm font-bold text-neutral-900 border border-neutral-300 rounded-xl focus:ring-2 focus:ring-primary focus:border-primary outline-none"
                />
              </div>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {[300000, 500000, 750000, 1000000, 1500000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setInputMode('annual_ctc');
                      setAmount(preset);
                    }}
                    className="px-2 py-1 text-[11px] font-medium bg-neutral-100 hover:bg-neutral-200 text-neutral-700 rounded-lg transition-colors"
                  >
                    ₹{(preset / 100000).toFixed(preset % 100000 === 0 ? 0 : 1)} LPA
                  </button>
                ))}
              </div>
            </div>

            {/* Attendance Settings */}
            <div className="pt-3 border-t border-neutral-100 space-y-3">
              <span className="block text-xs font-bold text-neutral-700 uppercase tracking-wider">
                Monthly Working Days
              </span>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] text-neutral-500 mb-0.5">Calendar Days</label>
                  <input
                    type="number"
                    min="1"
                    max="31"
                    value={totalCalendarDays}
                    onChange={(e) => setTotalCalendarDays(parseInt(e.target.value) || 30)}
                    className="w-full px-2.5 py-1.5 text-xs border border-neutral-200 rounded-lg text-center font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-neutral-500 mb-0.5">Present Days</label>
                  <input
                    type="number"
                    min="0"
                    max={totalCalendarDays}
                    value={presentDays}
                    onChange={(e) => setPresentDays(parseInt(e.target.value) || 0)}
                    className="w-full px-2.5 py-1.5 text-xs border border-neutral-200 rounded-lg text-center font-semibold text-emerald-700"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-neutral-500 mb-0.5">Paid Leaves</label>
                  <input
                    type="number"
                    min="0"
                    max={totalCalendarDays}
                    value={paidLeaves}
                    onChange={(e) => setPaidLeaves(parseInt(e.target.value) || 0)}
                    className="w-full px-2.5 py-1.5 text-xs border border-neutral-200 rounded-lg text-center font-semibold text-blue-700"
                  />
                </div>
              </div>
            </div>

            {/* Statutory Opt-ins */}
            <div className="pt-3 border-t border-neutral-100 space-y-2.5">
              <span className="block text-xs font-bold text-neutral-700 uppercase tracking-wider">
                Statutory Deductions & Opt-ins
              </span>

              <label className="flex items-center justify-between text-xs p-2 rounded-xl border border-neutral-100 hover:bg-neutral-50 cursor-pointer">
                <div>
                  <span className="font-semibold text-neutral-800 block">Provident Fund (EPF 12%)</span>
                  <span className="text-[10px] text-neutral-400">Employee 12% + Employer 12%</span>
                </div>
                <input
                  type="checkbox"
                  checked={pfEnabled}
                  onChange={(e) => setPfEnabled(e.target.checked)}
                  className="rounded text-primary focus:ring-primary h-4 w-4"
                />
              </label>

              {pfEnabled && (
                <label className="flex items-center justify-between text-xs p-2 rounded-xl border border-neutral-100 hover:bg-neutral-50 cursor-pointer pl-4 bg-neutral-50/50">
                  <div>
                    <span className="font-medium text-neutral-700 block">Cap PF at ₹15,000 Wage Limit</span>
                    <span className="text-[10px] text-neutral-400">Restricts PF contribution to ₹1,800/month</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={capPfAt15k}
                    onChange={(e) => setCapPfAt15k(e.target.checked)}
                    className="rounded text-primary focus:ring-primary h-4 w-4"
                  />
                </label>
              )}

              <label className="flex items-center justify-between text-xs p-2 rounded-xl border border-neutral-100 hover:bg-neutral-50 cursor-pointer">
                <div>
                  <span className="font-semibold text-neutral-800 block">Professional Tax (PT)</span>
                  <span className="text-[10px] text-neutral-400">Standard state deduction</span>
                </div>
                <div className="flex items-center gap-1">
                  <span className="text-xs text-neutral-500">₹</span>
                  <input
                    type="number"
                    value={professionalTax}
                    onChange={(e) => setProfessionalTax(parseInt(e.target.value) || 0)}
                    className="w-16 px-2 py-1 text-xs border border-neutral-200 rounded-lg text-right font-semibold"
                  />
                </div>
              </label>

              <label className="flex items-center justify-between text-xs p-2 rounded-xl border border-neutral-100 hover:bg-neutral-50 cursor-pointer">
                <div>
                  <span className="font-semibold text-neutral-800 block">Gratuity (4.81% of Basic)</span>
                  <span className="text-[10px] text-neutral-400">Statutory retirement benefit in CTC</span>
                </div>
                <input
                  type="checkbox"
                  checked={gratuityEnabled}
                  onChange={(e) => setGratuityEnabled(e.target.checked)}
                  className="rounded text-primary focus:ring-primary h-4 w-4"
                />
              </label>
            </div>
          </div>
        </div>

        {/* Detailed Itemized Breakdown Column */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white rounded-xl border border-neutral-200/80 p-5 shadow-sm space-y-5">
            <h3 className="text-sm font-bold text-neutral-900 flex items-center justify-between">
              <span className="flex items-center gap-2">
                <i className="fas fa-list-check text-primary" />
                <span>Salary Structure & Component Breakdown</span>
              </span>
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800">
                Monthly Breakdown
              </span>
            </h3>

            {/* 1. Earnings */}
            <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/20 overflow-hidden">
              <div className="flex items-center justify-between px-4 py-2.5 bg-emerald-50/80 border-b border-emerald-200/70">
                <span className="text-xs font-bold text-emerald-800 uppercase tracking-wider flex items-center gap-1.5">
                  <i className="fas fa-arrow-trend-up text-emerald-600" />
                  <span>A. Gross Earnings / Income</span>
                </span>
                <span className="text-xs font-bold text-emerald-800">
                  ₹{calculation.earnedGrossSalary.toLocaleString()}
                </span>
              </div>
              <div className="divide-y divide-emerald-100/50 text-xs p-1">
                <div className="flex items-center justify-between py-2 px-3">
                  <span className="text-neutral-700">Basic Salary ({basicPct}% of Gross)</span>
                  <span className="font-semibold text-neutral-900">₹{calculation.earnedBasic.toLocaleString()}</span>
                </div>
                <div className="flex items-center justify-between py-2 px-3">
                  <span className="text-neutral-700">House Rent Allowance (HRA) ({hraPct}% of Basic)</span>
                  <span className="font-semibold text-neutral-900">₹{calculation.earnedHra.toLocaleString()}</span>
                </div>
                <div className="flex items-center justify-between py-2 px-3">
                  <span className="text-neutral-700">Conveyance Allowance</span>
                  <span className="font-semibold text-neutral-900">₹{calculation.earnedConveyance.toLocaleString()}</span>
                </div>
                <div className="flex items-center justify-between py-2 px-3">
                  <span className="text-neutral-700">Medical Allowance</span>
                  <span className="font-semibold text-neutral-900">₹{calculation.earnedMedical.toLocaleString()}</span>
                </div>
                <div className="flex items-center justify-between py-2 px-3">
                  <span className="text-neutral-700">Special / Balancing Allowance</span>
                  <span className="font-semibold text-neutral-900">₹{calculation.earnedSpecial.toLocaleString()}</span>
                </div>
                {calculation.lopDeduction > 0 && (
                  <div className="flex items-center justify-between py-2 px-3 text-rose-600 bg-rose-50/50">
                    <span>Unpaid Absence / LWP Deduction ({calculation.unpaidDays} days)</span>
                    <span className="font-bold">-₹{calculation.lopDeduction.toLocaleString()}</span>
                  </div>
                )}
              </div>
            </div>

            {/* 2. Deductions */}
            <div className="rounded-xl border border-rose-200/70 bg-rose-50/20 overflow-hidden">
              <div className="flex items-center justify-between px-4 py-2.5 bg-rose-50/80 border-b border-rose-200/70">
                <span className="text-xs font-bold text-rose-800 uppercase tracking-wider flex items-center gap-1.5">
                  <i className="fas fa-arrow-trend-down text-rose-600" />
                  <span>B. Employee Deductions</span>
                </span>
                <span className="text-xs font-bold text-rose-800">
                  -₹{calculation.totalEmployeeDeductions.toLocaleString()}
                </span>
              </div>
              <div className="divide-y divide-rose-100/50 text-xs p-1">
                <div className="flex items-center justify-between py-2 px-3">
                  <div>
                    <span className="text-neutral-700 block">Provident Fund (EPF Employee 12%)</span>
                    <span className="text-[10px] text-neutral-400">Statutory retirement deduction</span>
                  </div>
                  <span className="font-semibold text-neutral-900">₹{calculation.epfEmployee.toLocaleString()}</span>
                </div>
                <div className="flex items-center justify-between py-2 px-3">
                  <div>
                    <span className="text-neutral-700 block">Employee State Insurance (ESIC 0.75%)</span>
                    <span className="text-[10px] text-neutral-400">{calculation.esiEmployee > 0 ? 'Applicable (Gross <= ₹21,000)' : 'Exempt (Gross > ₹21,000)'}</span>
                  </div>
                  <span className="font-semibold text-neutral-900">₹{calculation.esiEmployee.toLocaleString()}</span>
                </div>
                <div className="flex items-center justify-between py-2 px-3">
                  <span className="text-neutral-700">Professional Tax (PT)</span>
                  <span className="font-semibold text-neutral-900">₹{calculation.pt.toLocaleString()}</span>
                </div>
              </div>
            </div>

            {/* 3. Employer Benefits */}
            <div className="rounded-xl border border-indigo-200/70 bg-indigo-50/20 overflow-hidden">
              <div className="flex items-center justify-between px-4 py-2.5 bg-indigo-50/80 border-b border-indigo-200/70">
                <span className="text-xs font-bold text-indigo-800 uppercase tracking-wider flex items-center gap-1.5">
                  <i className="fas fa-shield-heart text-indigo-600" />
                  <span>C. Employer Statutory Contributions (CTC Benefits)</span>
                </span>
                <span className="text-xs font-bold text-indigo-800">
                  ₹{calculation.totalEmployerCost.toLocaleString()}
                </span>
              </div>
              <div className="divide-y divide-indigo-100/50 text-xs p-1">
                <div className="flex items-center justify-between py-2 px-3">
                  <div>
                    <span className="text-neutral-700 block">Employer PF (12%)</span>
                    <span className="text-[10px] text-neutral-400">8.33% EPS + 3.67% EPF + admin charges</span>
                  </div>
                  <span className="font-semibold text-neutral-900">₹{calculation.epfEmployer.toLocaleString()}</span>
                </div>
                <div className="flex items-center justify-between py-2 px-3">
                  <div>
                    <span className="text-neutral-700 block">Employer ESI (3.25%)</span>
                    <span className="text-[10px] text-neutral-400">Health scheme contribution</span>
                  </div>
                  <span className="font-semibold text-neutral-900">₹{calculation.esiEmployer.toLocaleString()}</span>
                </div>
                <div className="flex items-center justify-between py-2 px-3">
                  <div>
                    <span className="text-neutral-700 block">Gratuity Provision (4.81%)</span>
                    <span className="text-[10px] text-neutral-400">15 days wage per completed year of service</span>
                  </div>
                  <span className="font-semibold text-neutral-900">₹{calculation.gratuity.toLocaleString()}</span>
                </div>
              </div>
            </div>

            {/* Summary Final Box */}
            <div className="p-4 rounded-xl bg-neutral-900 text-white flex flex-col sm:flex-row items-center justify-between gap-4">
              <div>
                <span className="text-[11px] text-neutral-400 uppercase tracking-wider block font-bold">
                  Final Take-Home Pay (A - B)
                </span>
                <span className="text-2xl font-black text-emerald-400">
                  ₹{calculation.netInHandMonthly.toLocaleString()} / month
                </span>
              </div>
              <div className="text-right">
                <span className="text-[11px] text-neutral-400 uppercase tracking-wider block font-bold">
                  Total Cost to Company (CTC)
                </span>
                <span className="text-lg font-bold text-neutral-200">
                  ₹{calculation.calculatedMonthlyCtc.toLocaleString()} / mo (₹{calculation.calculatedAnnualCtc.toLocaleString()} / yr)
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

