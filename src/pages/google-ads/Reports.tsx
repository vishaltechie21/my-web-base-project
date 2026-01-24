export default function GoogleAdsReports() {
  return (
    <div className="mx-auto w-full max-w-7xl">
      <div className="flex items-start mb-8">
        <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
          <i className="fas fa-chart-bar text-white text-xl"></i>
        </div>
        <div className="flex-1">
          <h1 className="text-4xl font-bold text-neutral-800 mb-2">Reports</h1>
          <p className="text-neutral-600 text-lg">View your performance reports</p>
        </div>
      </div>
      <div className="bg-background-secondary rounded-lg shadow-lg border p-6">
        <p className="text-neutral-600">Reports coming soon. Use Dashboard for key metrics.</p>
      </div>
    </div>
  );
}
