using ClientMVC.Models.Personal;
using ClientMVC.Services;
using Microsoft.AspNetCore.Mvc;

namespace ClientMVC.Areas.Personal.Controllers
{
    public class ReportsController : PersonalBaseController
    {
        private readonly IPersonalApiClient _api;

        public ReportsController(IPersonalApiClient api) => _api = api;

        public async Task<IActionResult> Index(int? month, int? year)
        {
            var m = month ?? DateTime.Today.Month;
            var y = year ?? DateTime.Today.Year;

            var summaryTask = _api.GetMonthlySummaryAsync(m, y);
            var categoryTask = _api.GetCategoryReportAsync(m, y);
            var walletTask = _api.GetWalletReportAsync(m, y);
            var budgetTask = _api.GetBudgetStatusAsync(m, y);
            var yearlyTask = _api.GetYearlyReportAsync(y);

            await Task.WhenAll(summaryTask, categoryTask, walletTask, budgetTask, yearlyTask);

            var trend = new List<MonthlyTrendPoint>();
            for (var i = 5; i >= 0; i--)
            {
                var d = new DateTime(y, m, 1).AddMonths(-i);
                var s = await _api.GetMonthlySummaryAsync(d.Month, d.Year);
                trend.Add(new MonthlyTrendPoint
                {
                    Month = d.Month,
                    Year = d.Year,
                    Label = $"T{d.Month}/{d.Year % 100}",
                    TotalSpent = s?.TotalSpent ?? 0,
                    ExpenseCount = s?.ExpenseCount ?? 0
                });
            }

            ViewBag.Month = m;
            ViewBag.Year = y;
            ViewBag.Summary = await summaryTask;
            ViewBag.ByCategory = await categoryTask;
            ViewBag.ByWallet = await walletTask;
            ViewBag.BudgetStatus = await budgetTask;
            ViewBag.Yearly = await yearlyTask;
            ViewBag.MonthlyTrend = trend;
            return View();
        }
    }
}
