(function () {
    const panel = document.getElementById('receiptOcrPanel');
    if (!panel) return;

    const scanUrl = panel.dataset.scanUrl;
    const fileInput = document.getElementById('ocrFileInput');
    const dropzone = document.getElementById('ocrDropzone');
    const placeholder = document.getElementById('ocrPlaceholder');
    const previewWrap = document.getElementById('ocrPreviewWrap');
    const preview = document.getElementById('ocrPreview');
    const pickBtn = document.getElementById('ocrPickBtn');
    const cameraBtn = document.getElementById('ocrCameraBtn');
    const scanBtn = document.getElementById('ocrScanBtn');
    const clearBtn = document.getElementById('ocrClearBtn');
    const statusEl = document.getElementById('ocrStatus');
    const rawHint = document.getElementById('ocrRawHint');
    const categoryHint = document.getElementById('ocrCategoryHint');

    const video = document.getElementById('ocrCameraVideo');
    const canvas = document.getElementById('ocrCameraCanvas');
    const captureBtn = document.getElementById('ocrCaptureBtn');
    const cameraModalEl = document.getElementById('ocrCameraModal');

    let selectedFile = null;
    let cameraStream = null;

    function getAntiForgeryToken() {
        const input = document.querySelector('#expenseForm input[name="__RequestVerificationToken"]');
        return input ? input.value : '';
    }

    function setStatus(message, type) {
        if (!statusEl) return;
        statusEl.classList.remove('d-none', 'text-danger', 'text-success', 'text-muted');
        statusEl.classList.add(type === 'error' ? 'text-danger' : type === 'ok' ? 'text-success' : 'text-muted');
        statusEl.textContent = message;
    }

    function showPreview(file) {
        selectedFile = file;
        scanBtn.disabled = !file;
        if (!file) {
            previewWrap.classList.add('d-none');
            placeholder.classList.remove('d-none');
            preview.removeAttribute('src');
            return;
        }
        const url = URL.createObjectURL(file);
        preview.src = url;
        previewWrap.classList.remove('d-none');
        placeholder.classList.add('d-none');
        setStatus('Đã chọn ảnh. Bấm «Quét hóa đơn» để AI đọc.', 'info');
        rawHint.classList.add('d-none');
    }

    function clearSelection() {
        selectedFile = null;
        fileInput.value = '';
        showPreview(null);
        setStatus('', 'info');
        statusEl.classList.add('d-none');
        rawHint.classList.add('d-none');
        if (categoryHint) categoryHint.textContent = '';
    }

    function setField(id, value) {
        const el = document.getElementById(id);
        if (!el || value == null || value === '') return;
        el.value = value;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
    }

    function formatDateInput(isoOrDate) {
        if (!isoOrDate) return null;
        const d = new Date(isoOrDate);
        if (isNaN(d.getTime())) return null;
        const yyyy = d.getFullYear();
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const dd = String(d.getDate()).padStart(2, '0');
        return `${yyyy}-${mm}-${dd}`;
    }

    function matchCategory(suggested) {
        if (!suggested) return;
        const select = document.getElementById('CategoryId');
        if (!select) return;
        const needle = suggested.toLowerCase().trim();
        let best = null;
        for (const opt of select.options) {
            if (!opt.value || opt.value === '0') continue;
            const text = (opt.text || '').toLowerCase();
            if (text === needle || text.includes(needle) || needle.includes(text)) {
                best = opt;
                break;
            }
        }
        if (best) {
            select.value = best.value;
            select.dispatchEvent(new Event('change', { bubbles: true }));
            if (categoryHint) categoryHint.textContent = `Đã chọn danh mục gợi ý: ${best.text}`;
        } else if (categoryHint) {
            categoryHint.textContent = `Gợi ý danh mục từ hóa đơn: ${suggested} (chọn thủ công nếu phù hợp)`;
        }
    }

    function applyOcrResult(data) {
        if (data.title) setField('Title', data.title);
        if (data.description) setField('Description', data.description);
        else if (data.merchant) setField('Description', data.merchant);
        if (data.amount != null) setField('Amount', data.amount);
        const dateStr = formatDateInput(data.expenseDate);
        if (dateStr) setField('ExpenseDate', dateStr);
        matchCategory(data.suggestedCategory);

        setStatus(data.message || 'Đã điền form từ hóa đơn. Kiểm tra trước khi lưu.', 'ok');
        if (data.rawText) {
            rawHint.classList.remove('d-none');
            rawHint.textContent = 'Nội dung đọc được: ' + data.rawText;
        }
    }

    // Antiforgery: gửi token kèm FormData
    async function scanReceiptWithToken() {
        if (!selectedFile || !scanUrl) return;
        scanBtn.disabled = true;
        setStatus('Đang gửi ảnh lên AI OCR...', 'info');

        const formData = new FormData();
        formData.append('file', selectedFile, selectedFile.name || 'receipt.jpg');
        formData.append('__RequestVerificationToken', getAntiForgeryToken());

        try {
            const res = await fetch(scanUrl, { method: 'POST', body: formData });
            const text = await res.text();
            let data;
            try { data = JSON.parse(text); } catch { data = { message: text || 'Phản hồi không hợp lệ.' }; }

            if (!res.ok) {
                setStatus(data.message || 'Quét hóa đơn thất bại.', 'error');
                return;
            }
            applyOcrResult(data);
        } catch {
            setStatus('Lỗi kết nối khi quét hóa đơn.', 'error');
        } finally {
            scanBtn.disabled = !selectedFile;
        }
    }

    pickBtn?.addEventListener('click', () => fileInput.click());
    fileInput?.addEventListener('change', () => {
        const f = fileInput.files && fileInput.files[0];
        if (f) showPreview(f);
    });
    clearBtn?.addEventListener('click', (e) => {
        e.stopPropagation();
        clearSelection();
    });
    scanBtn?.addEventListener('click', scanReceiptWithToken);

    dropzone?.addEventListener('click', (e) => {
        if (e.target.closest('#ocrClearBtn')) return;
        if (!selectedFile) fileInput.click();
    });
    dropzone?.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropzone.classList.add('is-dragover');
    });
    dropzone?.addEventListener('dragleave', () => dropzone.classList.remove('is-dragover'));
    dropzone?.addEventListener('drop', (e) => {
        e.preventDefault();
        dropzone.classList.remove('is-dragover');
        const f = e.dataTransfer?.files?.[0];
        if (f && f.type.startsWith('image/')) showPreview(f);
        else setStatus('Vui lòng thả file ảnh.', 'error');
    });

    function stopCamera() {
        if (cameraStream) {
            cameraStream.getTracks().forEach(t => t.stop());
            cameraStream = null;
        }
        if (video) video.srcObject = null;
    }

    cameraBtn?.addEventListener('click', async () => {
        if (!cameraModalEl || typeof bootstrap === 'undefined') {
            // Fallback: open file picker with capture
            fileInput.setAttribute('capture', 'environment');
            fileInput.click();
            return;
        }
        const modal = bootstrap.Modal.getOrCreateInstance(cameraModalEl);
        modal.show();
        try {
            cameraStream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: { ideal: 'environment' } },
                audio: false
            });
            video.srcObject = cameraStream;
            document.getElementById('ocrCameraHint').textContent = 'Canh hóa đơn vào khung rồi bấm Chụp.';
        } catch {
            document.getElementById('ocrCameraHint').textContent = 'Không mở được camera. Hãy dùng «Chọn ảnh».';
        }
    });

    cameraModalEl?.addEventListener('hidden.bs.modal', stopCamera);

    captureBtn?.addEventListener('click', () => {
        if (!video || !canvas || !video.videoWidth) return;
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(video, 0, 0);
        canvas.toBlob((blob) => {
            if (!blob) return;
            const file = new File([blob], `receipt-${Date.now()}.jpg`, { type: 'image/jpeg' });
            showPreview(file);
            stopCamera();
            if (typeof bootstrap !== 'undefined') {
                bootstrap.Modal.getOrCreateInstance(cameraModalEl).hide();
            }
        }, 'image/jpeg', 0.92);
    });
})();
