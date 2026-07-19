using ClientMVC.Models.Personal;
using ClientMVC.Services;
using Microsoft.AspNetCore.Mvc;

namespace ClientMVC.Areas.Personal.Controllers
{
    public class DashboardController : PersonalBaseController
    {
        private readonly IPersonalApiClient _api;

        public DashboardController(IPersonalApiClient api) => _api = api;

        public async Task<IActionResult> Index()
        {
            var now = DateTime.Today;
            var summaryTask = _api.GetMonthlySummaryAsync(now.Month, now.Year);
            var budgetsTask = _api.GetBudgetStatusAsync(now.Month, now.Year);
            var categoriesTask = _api.GetCategoryReportAsync(now.Month, now.Year);
            var walletsTask = _api.GetWalletReportAsync(now.Month, now.Year);
            var unreadTask = _api.GetUnreadCountAsync();

            await Task.WhenAll(summaryTask, budgetsTask, categoriesTask, walletsTask, unreadTask);

            var categories = await categoriesTask;
            var trend = await BuildMonthlyTrendAsync(now, months: 6);

            return View(new DashboardViewModel
            {
                Summary = await summaryTask,
                Budgets = await budgetsTask,
                Categories = categories,
                TopCategories = categories.Take(5).ToList(),
                Wallets = await walletsTask,
                MonthlyTrend = trend,
                UnreadNotifications = await unreadTask
            });
        }

        private async Task<List<MonthlyTrendPoint>> BuildMonthlyTrendAsync(DateTime now, int months)
        {
            var points = new List<MonthlyTrendPoint>();
            for (var i = months - 1; i >= 0; i--)
            {
                var d = now.AddMonths(-i);
                var s = await _api.GetMonthlySummaryAsync(d.Month, d.Year);
                points.Add(new MonthlyTrendPoint
                {
                    Month = d.Month,
                    Year = d.Year,
                    Label = $"T{d.Month}",
                    TotalSpent = s?.TotalSpent ?? 0,
                    ExpenseCount = s?.ExpenseCount ?? 0
                });
            }
            return points;
        }
    }
}
