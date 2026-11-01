import { useState } from 'react';

interface DateRange {
  startDate: string;
  endDate: string;
}

interface GoogleAdsDateRangePickerProps {
  value: DateRange;
  onChange: (range: DateRange) => void;
}

export default function GoogleAdsDateRangePicker({
  value,
  onChange,
}: GoogleAdsDateRangePickerProps) {
  const [customMode, setCustomMode] = useState(false);

  const presets = [
    { label: 'Last 7 days', days: 7 },
    { label: 'Last 30 days', days: 30 },
    { label: 'Last 90 days', days: 90 },
  ];

  const handlePresetClick = (days: number) => {
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    onChange({
      startDate: startDate.toISOString().split('T')[0],
      endDate: endDate.toISOString().split('T')[0],
    });
    setCustomMode(false);
  };

  return (
    <div className="flex items-center gap-2">
      <div className="flex gap-2">
        {presets.map((preset) => (
          <button
            key={preset.days}
            onClick={() => handlePresetClick(preset.days)}
            className={`px-3 py-1.5 text-sm font-medium rounded-md border transition-colors ${
              !customMode
                ? 'bg-primary text-white border-primary'
                : 'bg-background-secondary text-neutral-700 border-neutral-300 hover:bg-neutral-50'
            }`}
          >
            {preset.label}
          </button>
        ))}
        <button
          onClick={() => setCustomMode(true)}
          className={`px-3 py-1.5 text-sm font-medium rounded-md border transition-colors ${
            customMode
              ? 'bg-primary text-white border-primary'
              : 'bg-background-secondary text-neutral-700 border-neutral-300 hover:bg-neutral-50'
          }`}
        >
          Custom
        </button>
      </div>

      {customMode && (
        <div className="flex items-center gap-2 ml-4">
          <input
            type="date"
            value={value.startDate}
            onChange={(e) => onChange({ ...value, startDate: e.target.value })}
            className="px-3 py-1.5 text-sm border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
          />
          <span className="text-neutral-600">to</span>
          <input
            type="date"
            value={value.endDate}
            onChange={(e) => onChange({ ...value, endDate: e.target.value })}
            className="px-3 py-1.5 text-sm border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
          />
        </div>
      )}
    </div>
  );
}
