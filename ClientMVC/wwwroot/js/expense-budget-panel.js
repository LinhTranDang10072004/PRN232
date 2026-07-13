(function () {
    const fmt = (n) => new Intl.NumberFormat('vi-VN').format(n) + ' đ';

    const els = {
        category: document.getElementById('CategoryId'),
        wallet: document.getElementById('WalletId'),
        date: document.getElementById('ExpenseDate'),
        amount: document.getElementById('Amount'),
        budgetDetailId: document.getElementById('BudgetDetailId'),
        monthLabel: document.getElementById('budgetMonthLabel'),
        loading: document.getElementById('budgetPanelLoading'),
        empty: document.getElementById('budgetPanelEmpty'),
        content: document.getElementById('budgetPanelContent'),
        budgetName: document.getElementById('budgetName'),
        walletName: document.getElementById('walletName'),
        walletBalance: document.getElementById('walletBalance'),
        effectiveLimit: document.getElementById('effectiveLimit'),
        spentAmount: document.getElementById('spentAmount'),
        remainingAmount: document.getElementById('remainingAmount'),
        progressBar: document.getElementById('budgetProgressBar'),
        warnings: document.getElementById('budgetWarnings'),
        monthList: document.getElementById('monthBudgetList'),
        submitBtn: document.getElementById('btnSubmitExpense')
    };

    if (!els.category) return;

    const lookupUrl = document.getElementById('budgetPanel')?.dataset.lookupUrl || '';
    const monthBudgetsUrl = document.getElementById('budgetPanel')?.dataset.monthBudgetsUrl || '';

    let debounceTimer = null;

    function getDateParts() {
        if (!els.date?.value) return null;
        const d = new Date(els.date.value + 'T00:00:00');
        return { month: d.getMonth() + 1, year: d.getFullYear() };
    }

    function getAmount() {
        const v = parseFloat(els.amount?.value);
        return isNaN(v) || v <= 0 ? null : v;
    }

    function canLookup() {
        return els.category.value > 0 && els.wallet.value > 0 && els.date?.value;
    }

    function showLoading(show) {
        els.loading?.classList.toggle('d-none', !show);
    }

    function renderWarnings(data) {
        if (!els.warnings) return;
        const items = [];

        if (data.walletLessThanRemaining) {
            items.push('<div class="alert alert-danger py-2 px-3 small mb-2">Số dư ví không đủ cho khoản chi này. Ví không được phép âm.</div>');
        }

        if (data.budgetRemainingNegative) {
            const deficit = Math.abs(data.remainingAmount);
            items.push(`<div class="alert alert-warning py-2 px-3 small mb-2">Budget sẽ âm sau khoản chi: thiếu <strong>${fmt(deficit)}</strong> so với hạn mức.</div>`);
            if (data.walletBalance < deficit) {
                items.push(`<div class="alert alert-danger py-2 px-3 small mb-2">Số dư ví (${fmt(data.walletBalance)}) nhỏ hơn phần vượt budget (${fmt(deficit)}).</div>`);
            }
        } else if (data.isExceeded) {
            items.push('<div class="alert alert-warning py-2 px-3 small mb-2">Budget tháng này đã vượt hạn mức.</div>');
        }

        els.warnings.innerHTML = items.join('');
    }

    function renderLookup(data) {
        const parts = getDateParts();
        if (parts) {
            els.monthLabel.textContent = `${parts.month}/${parts.year}`;
        }

        if (!data.found) {
            els.empty.classList.remove('d-none');
            els.content.classList.add('d-none');
            if (els.budgetDetailId) els.budgetDetailId.value = '';
            let msg = data.message || 'Không tìm thấy budget.';
            if (data.walletName) {
                msg += ` Ví <strong>${data.walletName}</strong>: ${fmt(data.walletBalance)}.`;
            }
            els.empty.innerHTML = msg;
            if (els.submitBtn) els.submitBtn.disabled = data.walletLessThanRemaining;
            return;
        }

        els.empty.classList.add('d-none');
        els.content.classList.remove('d-none');

        if (els.budgetDetailId && data.budgetDetailId) {
            els.budgetDetailId.value = data.budgetDetailId;
        }

        els.budgetName.textContent = data.budgetName || '—';
        els.walletName.textContent = data.walletName || '—';
        els.walletBalance.textContent = fmt(data.walletBalance);
        els.effectiveLimit.textContent = fmt(data.effectiveLimit);
        els.spentAmount.textContent = fmt(data.spentAmount);

        const rem = data.remainingAmount;
        els.remainingAmount.textContent = fmt(rem);
        els.remainingAmount.className = rem < 0 ? 'text-danger fw-bold' : 'text-success fw-bold';

        const pct = data.effectiveLimit > 0
            ? Math.min(100, Math.round((data.spentAmount + (getAmount() || 0)) / data.effectiveLimit * 100))
            : 0;
        els.progressBar.style.width = pct + '%';
        els.progressBar.className = 'progress-bar ' + (rem < 0 ? 'bg-danger' : pct >= 80 ? 'bg-warning' : 'bg-success');

        renderWarnings(data);

        if (els.submitBtn) {
            els.submitBtn.disabled = data.walletLessThanRemaining;
        }
    }

    async function fetchLookup() {
        if (!canLookup() || !lookupUrl) {
            els.content?.classList.add('d-none');
            els.empty?.classList.remove('d-none');
            if (els.empty) els.empty.textContent = 'Chưa chọn đủ thông tin.';
            if (els.submitBtn) els.submitBtn.disabled = false;
            return;
        }

        const parts = getDateParts();
        const amount = getAmount();
        const qs = new URLSearchParams({
            categoryId: els.category.value,
            walletId: els.wallet.value,
            month: parts.month,
            year: parts.year
        });
        if (amount) qs.set('amount', amount);

        showLoading(true);
        try {
            const res = await fetch(`${lookupUrl}?${qs}`);
            const data = await res.json();
            renderLookup(data);
        } catch {
            if (els.empty) {
                els.empty.classList.remove('d-none');
                els.empty.textContent = 'Lỗi khi tải thông tin budget.';
            }
        } finally {
            showLoading(false);
        }
    }

    async function fetchMonthBudgets() {
        if (!monthBudgetsUrl || !els.date?.value) return;
        const parts = getDateParts();
        if (!parts) return;

        try {
            const res = await fetch(`${monthBudgetsUrl}?month=${parts.month}&year=${parts.year}`);
            const list = await res.json();
            if (!list.length) {
                els.monthList.innerHTML = '<p class="text-muted mb-0">Chưa có budget tháng này.</p>';
                return;
            }
            els.monthList.innerHTML = list.map(b => {
                const eff = b.limitAmount - b.carryOverDebt;
                const pct = eff > 0 ? Math.min(100, Math.round(b.spentAmount / eff * 100)) : 0;
                const status = b.isExceeded ? 'text-danger' : 'text-muted';
                return `<div class="expense-month-budget-item mb-2">
                    <div class="d-flex justify-content-between">
                        <span>${b.name}</span>
                        <span class="${status}">${pct}%</span>
                    </div>
                    <div class="text-muted">${b.categoryName || ''} · Còn ${fmt(b.remainingAmount)}</div>
                </div>`;
            }).join('');
        } catch {
            els.monthList.innerHTML = '<p class="text-muted mb-0">Không tải được danh sách.</p>';
        }
    }

    function scheduleRefresh() {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
            fetchLookup();
            fetchMonthBudgets();
        }, 250);
    }

    ['change', 'input'].forEach(evt => {
        els.category?.addEventListener(evt, scheduleRefresh);
        els.wallet?.addEventListener(evt, scheduleRefresh);
        els.date?.addEventListener(evt, scheduleRefresh);
        els.amount?.addEventListener(evt, scheduleRefresh);
    });

    scheduleRefresh();
})();
