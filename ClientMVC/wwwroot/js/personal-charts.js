window.FinanceCharts = (function () {
    const PALETTE = [
        '#2563EB', '#059669', '#D97706', '#DB2777',
        '#0891B2', '#7C3AED', '#EA580C', '#0D9488',
        '#4F46E5', '#65A30D'
    ];

    const fmt = (n) => new Intl.NumberFormat('vi-VN').format(Math.round(n || 0)) + ' đ';

    function colors(count) {
        const out = [];
        for (let i = 0; i < count; i++) out.push(PALETTE[i % PALETTE.length]);
        return out;
    }

    function baseTooltip() {
        return {
            backgroundColor: 'rgba(15, 23, 42, 0.92)',
            titleFont: { size: 13, weight: '600' },
            bodyFont: { size: 12 },
            padding: 12,
            cornerRadius: 10,
            displayColors: true,
            callbacks: {
                label: (ctx) => {
                    const val = ctx.parsed.y ?? ctx.parsed ?? ctx.raw;
                    const label = ctx.label || ctx.dataset.label || '';
                    return ` ${label}: ${fmt(val)}`;
                }
            }
        };
    }

    function createDonut(canvasId, labels, values, centerText) {
        const el = document.getElementById(canvasId);
        if (!el || typeof Chart === 'undefined') return null;
        const total = values.reduce((a, b) => a + b, 0);
        const wrap = el.closest('.chart-canvas-wrap');

        const chart = new Chart(el, {
            type: 'doughnut',
            data: {
                labels,
                datasets: [{
                    data: values,
                    backgroundColor: colors(values.length),
                    borderWidth: 3,
                    borderColor: '#fff',
                    hoverOffset: 8,
                    borderRadius: 4
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: '68%',
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        ...baseTooltip(),
                        callbacks: {
                            label: (ctx) => {
                                const v = ctx.raw || 0;
                                const pct = total > 0 ? Math.round(v / total * 100) : 0;
                                return ` ${ctx.label}: ${fmt(v)} (${pct}%)`;
                            }
                        }
                    }
                },
                animation: { animateRotate: true, duration: 900 }
            }
        });

        if (wrap && centerText !== false) {
            let center = wrap.querySelector('.chart-center-label');
            if (!center) {
                center = document.createElement('div');
                center.className = 'chart-center-label';
                wrap.appendChild(center);
            }
            center.innerHTML = `<span class="chart-center-value">${fmt(total)}</span><span class="chart-center-sub">Tổng chi</span>`;
        }
        return chart;
    }

    function createBar(canvasId, labels, values, horizontal) {
        const el = document.getElementById(canvasId);
        if (!el || typeof Chart === 'undefined') return null;
        return new Chart(el, {
            type: 'bar',
            data: {
                labels,
                datasets: [{
                    label: 'Chi tiêu',
                    data: values,
                    backgroundColor: colors(values.length).map(c => c + 'CC'),
                    borderColor: colors(values.length),
                    borderWidth: 0,
                    borderRadius: 8,
                    maxBarThickness: horizontal ? 28 : 42
                }]
            },
            options: {
                indexAxis: horizontal ? 'y' : 'x',
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: baseTooltip()
                },
                scales: {
                    x: {
                        grid: { display: !horizontal, color: 'rgba(148,163,184,0.2)' },
                        ticks: {
                            color: '#64748b',
                            callback: horizontal
                                ? (v) => new Intl.NumberFormat('vi-VN', { notation: 'compact' }).format(v)
                                : undefined
                        }
                    },
                    y: {
                        beginAtZero: true,
                        grid: { display: horizontal, color: 'rgba(148,163,184,0.2)' },
                        ticks: {
                            color: '#64748b',
                            callback: horizontal
                                ? undefined
                                : (v) => new Intl.NumberFormat('vi-VN', { notation: 'compact' }).format(v)
                        }
                    }
                },
                animation: { duration: 800 }
            }
        });
    }

    function createBudgetCompare(canvasId, labels, spent, limits) {
        const el = document.getElementById(canvasId);
        if (!el || typeof Chart === 'undefined') return null;
        return new Chart(el, {
            type: 'bar',
            data: {
                labels,
                datasets: [
                    {
                        label: 'Đã chi',
                        data: spent,
                        backgroundColor: '#F87171',
                        borderRadius: 6,
                        maxBarThickness: 26
                    },
                    {
                        label: 'Hạn mức',
                        data: limits,
                        backgroundColor: '#93C5FD',
                        borderRadius: 6,
                        maxBarThickness: 26
                    }
                ]
            },
            options: {
                indexAxis: 'y',
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: 'bottom',
                        labels: { boxWidth: 12, usePointStyle: true, pointStyle: 'circle', padding: 16 }
                    },
                    tooltip: baseTooltip()
                },
                scales: {
                    x: {
                        beginAtZero: true,
                        grid: { color: 'rgba(148,163,184,0.2)' },
                        ticks: {
                            color: '#64748b',
                            callback: (v) => new Intl.NumberFormat('vi-VN', { notation: 'compact' }).format(v)
                        }
                    },
                    y: { grid: { display: false }, ticks: { color: '#334155' } }
                }
            }
        });
    }

    function createTrend(canvasId, labels, values) {
        const el = document.getElementById(canvasId);
        if (!el || typeof Chart === 'undefined') return null;
        const ctx = el.getContext('2d');
        const gradient = ctx.createLinearGradient(0, 0, 0, 220);
        gradient.addColorStop(0, 'rgba(37, 99, 235, 0.35)');
        gradient.addColorStop(1, 'rgba(37, 99, 235, 0.02)');

        return new Chart(el, {
            type: 'line',
            data: {
                labels,
                datasets: [{
                    label: 'Chi tiêu',
                    data: values,
                    borderColor: '#2563EB',
                    backgroundColor: gradient,
                    fill: true,
                    tension: 0.4,
                    pointRadius: 4,
                    pointHoverRadius: 6,
                    pointBackgroundColor: '#fff',
                    pointBorderColor: '#2563EB',
                    pointBorderWidth: 2,
                    borderWidth: 3
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: baseTooltip()
                },
                scales: {
                    x: { grid: { display: false }, ticks: { color: '#64748b' } },
                    y: {
                        beginAtZero: true,
                        grid: { color: 'rgba(148,163,184,0.25)' },
                        ticks: {
                            color: '#64748b',
                            callback: (v) => new Intl.NumberFormat('vi-VN', { notation: 'compact' }).format(v)
                        }
                    }
                }
            }
        });
    }

    function renderLegend(containerId, labels, values) {
        const el = document.getElementById(containerId);
        if (!el) return;
        const total = values.reduce((a, b) => a + b, 0) || 1;
        const cols = colors(labels.length);
        el.innerHTML = labels.map((label, i) => {
            const pct = Math.round(values[i] / total * 100);
            return `<div class="chart-legend-item">
                <span class="chart-legend-dot" style="background:${cols[i]}"></span>
                <span class="chart-legend-name">${label}</span>
                <span class="chart-legend-meta">${fmt(values[i])} · ${pct}%</span>
            </div>`;
        }).join('');
    }

    return { createDonut, createBar, createBudgetCompare, createTrend, renderLegend, fmt, colors };
})();
