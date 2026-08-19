(function(){
  "use strict";

  var STORAGE_KEY = "noxan_data_v1";
  var WEEKDAYS = ["Pazar","Pazartesi","Salı","Çarşamba","Perşembe","Cuma","Cumartesi"];

  // ---------- State ----------
  var state = loadState();
  var currentSupplierId = null; // used by list-detail / supplier-detail screens
  var recentEntries = []; // session-only feed, most recent first

  function loadState(){
    try{
      var raw = localStorage.getItem(STORAGE_KEY);
      if(raw){
        var parsed = JSON.parse(raw);
        if(parsed && Array.isArray(parsed.suppliers)) return parsed;
      }
    }catch(e){ console.warn("NOXAN: state okunamadı", e); }
    return { suppliers: [] };
  }

  function saveState(){
    try{ localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
    catch(e){ console.warn("NOXAN: state kaydedilemedi", e); }
  }

  function uid(){ return Date.now().toString(36) + Math.random().toString(36).slice(2,7); }

  function normalize(s){
    if(!s) return "";
    try{ s = s.toLocaleLowerCase('tr-TR'); }catch(e){ s = s.toLowerCase(); }
    return s.trim().replace(/\s+/g, ' ').replace(/[.,!?;:]+$/g, '');
  }

  function getSupplier(id){
    for(var i=0;i<state.suppliers.length;i++){ if(state.suppliers[i].id===id) return state.suppliers[i]; }
    return null;
  }

  // ---------- Matching ----------
  function findMatch(rawInput){
    var input = normalize(rawInput);
    if(!input) return null;
    var candidates = [];
    state.suppliers.forEach(function(sup){
      (sup.keywords||[]).forEach(function(kw){
        var nkw = normalize(kw);
        if(nkw) candidates.push({ kw:nkw, display:kw, supplier:sup });
      });
    });
    candidates.sort(function(a,b){ return b.kw.length - a.kw.length; });

    for(var i=0;i<candidates.length;i++){
      if(input.indexOf(candidates[i].kw) !== -1) return { supplier:candidates[i].supplier, keyword:candidates[i].kw, displayKeyword:candidates[i].display };
    }
    if(input.length >= 3){
      for(var j=0;j<candidates.length;j++){
        if(candidates[j].kw.indexOf(input) !== -1) return { supplier:candidates[j].supplier, keyword:candidates[j].kw, displayKeyword:candidates[j].display };
      }
    }
    return null;
  }

  // ---------- Mutations ----------
  function addItemToSupplier(supplierId, rawText){
    var sup = getSupplier(supplierId);
    if(!sup) return;
    var norm = normalize(rawText);
    var existing = null;
    for(var i=0;i<sup.items.length;i++){
      if(sup.items[i].norm === norm){ existing = sup.items[i]; break; }
    }
    var now = Date.now();
    if(existing){
      existing.count += 1;
      existing.lastAt = now;
    } else {
      sup.items.push({ id: uid(), text: rawText.trim(), norm: norm, count:1, addedAt: now, lastAt: now });
    }
    saveState();
    recentEntries.unshift({ term: rawText.trim(), supplierName: sup.name, at: now });
    recentEntries = recentEntries.slice(0, 6);
    renderRecent();
  }

  function createSupplier(name, orderDay){
    var sup = { id: uid(), name: name.trim(), orderDay: orderDay || "", keywords: [], items: [], createdAt: Date.now() };
    state.suppliers.push(sup);
    saveState();
    return sup;
  }

  function addKeywordToSupplier(supplierId, rawKeyword){
    var sup = getSupplier(supplierId);
    if(!sup) return;
    var norm = normalize(rawKeyword);
    if(!norm) return;
    var already = sup.keywords.some(function(k){ return normalize(k) === norm; });
    if(!already){ sup.keywords.push(rawKeyword.trim()); saveState(); }
  }

  function removeKeywordFromSupplier(supplierId, keyword){
    var sup = getSupplier(supplierId);
    if(!sup) return;
    sup.keywords = sup.keywords.filter(function(k){ return k !== keyword; });
    saveState();
  }

  function resetSupplierList(supplierId){
    var sup = getSupplier(supplierId);
    if(!sup) return;
    sup.items = [];
    sup.lastResetAt = Date.now();
    saveState();
  }

  function deleteSupplier(supplierId){
    state.suppliers = state.suppliers.filter(function(s){ return s.id !== supplierId; });
    saveState();
  }

  // ---------- Navigation ----------
  function showScreen(name){
    document.querySelectorAll('.screen').forEach(function(el){
      el.classList.toggle('hidden', el.getAttribute('data-screen') !== name);
    });
    if(name === 'lists') renderListsOverview();
    if(name === 'suppliers') renderSuppliersOverview();
    if(name === 'list-detail') renderListDetail();
    if(name === 'supplier-detail') renderSupplierDetail();
    if(name === 'home'){
      var input = document.getElementById('input-entry');
      if(input) setTimeout(function(){ input.focus(); }, 50);
    }
  }

  function closeMenu(){ document.getElementById('menu-overlay').classList.add('hidden'); }
  function openMenu(){ document.getElementById('menu-overlay').classList.remove('hidden'); }

  // ---------- Rendering ----------
  function relativeDay(ts){
    var d = new Date(ts);
    var now = new Date();
    var sameDay = d.toDateString() === now.toDateString();
    if(sameDay) return "bugün";
    var yest = new Date(now); yest.setDate(now.getDate()-1);
    if(d.toDateString() === yest.toDateString()) return "dün";
    return WEEKDAYS[d.getDay()];
  }

  function todayName(){ return WEEKDAYS[new Date().getDay()]; }

  function renderRecent(){
    var wrap = document.getElementById('recent-wrap');
    var list = document.getElementById('recent-list');
    if(!recentEntries.length){ wrap.hidden = true; return; }
    wrap.hidden = false;
    list.innerHTML = "";
    recentEntries.forEach(function(e){
      var li = document.createElement('li');
      li.innerHTML = '<span class="r-term">'+escapeHtml(e.term)+'</span><span class="r-supplier">'+escapeHtml(e.supplierName)+'</span>';
      list.appendChild(li);
    });
  }

  function escapeHtml(s){
    return String(s).replace(/[&<>"']/g, function(c){
      return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];
    });
  }

  function renderListsOverview(){
    var main = document.getElementById('lists-overview-main');
    main.innerHTML = "";
    if(!state.suppliers.length){
      main.innerHTML = '<div class="empty-state">Henüz tedarikçi eklenmedi.<br>Önce Tedarikçiler ekranından bir tedarikçi ekleyin.</div>';
      return;
    }
    var today = todayName();
    state.suppliers.forEach(function(sup){
      var card = document.createElement('div');
      card.className = 'card';
      var count = sup.items.length;
      var sub = sup.orderDay ? ('Sipariş günü: ' + sup.orderDay) : 'Sipariş günü belirtilmedi';
      var isToday = sup.orderDay && sup.orderDay === today;
      card.innerHTML =
        '<div class="card-left"><span class="card-name">'+escapeHtml(sup.name)+'</span>' +
        '<span class="card-sub'+(isToday?' today':'')+'">'+escapeHtml(sub)+(isToday?' · bugün!':'')+'</span></div>' +
        '<span class="badge'+(count===0?' zero':'')+'">'+count+'</span>';
      card.addEventListener('click', function(){ currentSupplierId = sup.id; showScreen('list-detail'); });
      main.appendChild(card);
    });
  }

  function renderListDetail(){
    var sup = getSupplier(currentSupplierId);
    var main = document.getElementById('list-detail-main');
    var title = document.getElementById('list-detail-title');
    if(!sup){ showScreen('lists'); return; }
    title.textContent = sup.name;
    main.innerHTML = "";

    var dayLine = document.createElement('div');
    dayLine.className = 'order-day-line';
    dayLine.textContent = sup.orderDay ? ('Sipariş günü: ' + sup.orderDay) : 'Sipariş günü belirtilmedi';
    main.appendChild(dayLine);

    if(!sup.items.length){
      var empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = 'Bu hafta için eksik yok 🎉';
      main.appendChild(empty);
    } else {
      var itemsSorted = sup.items.slice().sort(function(a,b){ return a.addedAt - b.addedAt; });
      itemsSorted.forEach(function(it){
        var row = document.createElement('div');
        row.className = 'item-row';
        row.innerHTML =
          '<div><div class="i-text">'+escapeHtml(it.text)+'</div><div class="i-meta">'+relativeDay(it.addedAt)+' eklendi</div></div>' +
          (it.count>1 ? '<span class="item-count">x'+it.count+'</span>' : '');
        main.appendChild(row);
      });
    }

    var actions = document.createElement('div');
    actions.className = 'list-actions';
    var copyBtn = document.createElement('button');
    copyBtn.className = 'btn-secondary';
    copyBtn.textContent = '📋 Listeyi Kopyala';
    copyBtn.disabled = !sup.items.length;
    copyBtn.addEventListener('click', function(){ copyListToClipboard(sup); });
    actions.appendChild(copyBtn);

    var resetBtn = document.createElement('button');
    resetBtn.className = 'btn-primary';
    resetBtn.textContent = '✅ Sipariş Verildi — Listeyi Sıfırla';
    resetBtn.disabled = !sup.items.length;
    resetBtn.addEventListener('click', function(){
      openConfirm(
        'Liste sıfırlansın mı?',
        sup.name + ' listesindeki ' + sup.items.length + ' ürün sıfırlanacak ve yeni hafta için boş bir liste başlayacak.',
        function(){ resetSupplierList(sup.id); renderListDetail(); renderListsOverview(); showToast('Liste sıfırlandı'); }
      );
    });
    actions.appendChild(resetBtn);
    main.appendChild(actions);
  }

  function copyListToClipboard(sup){
    var lines = sup.items.slice().sort(function(a,b){return a.addedAt-b.addedAt;}).map(function(it){
      return '- ' + it.text + (it.count>1 ? ' (x'+it.count+')' : '');
    });
    var text = sup.name + ' — Eksik Listesi\n' + lines.join('\n');
    var done = function(){ showToast('Liste kopyalandı'); };
    if(navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(text).then(done).catch(function(){ fallbackCopy(text, done); });
    } else {
      fallbackCopy(text, done);
    }
  }

  function fallbackCopy(text, done){
    var ta = document.createElement('textarea');
    ta.value = text; ta.style.position='fixed'; ta.style.opacity='0';
    document.body.appendChild(ta); ta.focus(); ta.select();
    try{ document.execCommand('copy'); }catch(e){}
    document.body.removeChild(ta);
    done();
  }

  function renderSuppliersOverview(){
    var main = document.getElementById('suppliers-overview-main');
    main.innerHTML = "";
    if(!state.suppliers.length){
      main.innerHTML = '<div class="empty-state">Henüz tedarikçi eklenmedi.<br>Aşağıdaki butonla ilk tedarikçinizi ekleyin.</div>';
      return;
    }
    state.suppliers.forEach(function(sup){
      var card = document.createElement('div');
      card.className = 'card';
      var sub = (sup.orderDay ? sup.orderDay + ' · ' : '') + sup.keywords.length + ' kelime';
      card.innerHTML =
        '<div class="card-left"><span class="card-name">'+escapeHtml(sup.name)+'</span><span class="card-sub">'+escapeHtml(sub)+'</span></div>' +
        '<span class="badge zero">'+sup.keywords.length+'</span>';
      card.addEventListener('click', function(){ currentSupplierId = sup.id; showScreen('supplier-detail'); });
      main.appendChild(card);
    });
  }

  function renderSupplierDetail(){
    var sup = getSupplier(currentSupplierId);
    var main = document.getElementById('supplier-detail-main');
    var title = document.getElementById('supplier-detail-title');
    if(!sup){ showScreen('suppliers'); return; }
    title.textContent = sup.name;
    main.innerHTML = "";

    var dayTitle = document.createElement('div');
    dayTitle.className = 'section-title';
    dayTitle.textContent = 'Sipariş Günü';
    main.appendChild(dayTitle);

    var dayRow = document.createElement('div');
    dayRow.className = 'day-select-row';
    var select = document.createElement('select');
    select.innerHTML = '<option value="">Belirtilmedi</option>' + WEEKDAYS.filter(function(d){return d!=="Pazar";}).concat(["Pazar"]).map(function(d){
      return '<option value="'+d+'"'+(sup.orderDay===d?' selected':'')+'>'+d+'</option>';
    }).join('');
    select.addEventListener('change', function(){ sup.orderDay = select.value; saveState(); renderListsOverview(); });
    dayRow.appendChild(select);
    main.appendChild(dayRow);

    var kwTitle = document.createElement('div');
    kwTitle.className = 'section-title';
    kwTitle.textContent = 'Bağlı Kelimeler';
    main.appendChild(kwTitle);

    var chips = document.createElement('div');
    chips.className = 'chips';
    if(!sup.keywords.length){
      var none = document.createElement('div');
      none.className = 'card-sub';
      none.textContent = 'Henüz kelime eklenmedi.';
      chips.appendChild(none);
    } else {
      sup.keywords.forEach(function(kw){
        var chip = document.createElement('div');
        chip.className = 'chip';
        chip.innerHTML = '<span>'+escapeHtml(kw)+'</span>';
        var rm = document.createElement('button');
        rm.textContent = '✕';
        rm.addEventListener('click', function(){ removeKeywordFromSupplier(sup.id, kw); renderSupplierDetail(); });
        chip.appendChild(rm);
        chips.appendChild(chip);
      });
    }
    main.appendChild(chips);

    var addRow = document.createElement('div');
    addRow.className = 'add-keyword-row';
    var kwInput = document.createElement('input');
    kwInput.placeholder = 'Yeni kelime ekle';
    var kwBtn = document.createElement('button');
    kwBtn.textContent = 'Ekle';
    var addKw = function(){
      if(kwInput.value.trim()){ addKeywordToSupplier(sup.id, kwInput.value); kwInput.value=''; renderSupplierDetail(); }
    };
    kwBtn.addEventListener('click', addKw);
    kwInput.addEventListener('keydown', function(e){ if(e.key==='Enter'){ e.preventDefault(); addKw(); } });
    addRow.appendChild(kwInput); addRow.appendChild(kwBtn);
    main.appendChild(addRow);

    var goListBtn = document.createElement('button');
    goListBtn.className = 'btn-secondary';
    goListBtn.style.marginTop = '26px';
    goListBtn.textContent = '📋 Bu tedarikçinin listesini görüntüle ('+sup.items.length+')';
    goListBtn.addEventListener('click', function(){ currentSupplierId = sup.id; showScreen('list-detail'); });
    main.appendChild(goListBtn);
  }

  // ---------- Assign modal ----------
  var pendingRawText = null;

  function openAssignModal(rawText){
    pendingRawText = rawText;
    document.getElementById('assign-term').textContent = rawText.trim();
    var listEl = document.getElementById('assign-supplier-list');
    listEl.innerHTML = "";
    state.suppliers.forEach(function(sup){
      var btn = document.createElement('button');
      btn.className = 'assign-supplier-btn';
      btn.textContent = sup.name;
      btn.addEventListener('click', function(){
        addKeywordToSupplier(sup.id, rawText);
        addItemToSupplier(sup.id, rawText);
        showToast('"'+rawText.trim()+'" → '+sup.name+' listesine eklendi');
        closeAssignModal();
        clearEntryInput();
      });
      listEl.appendChild(btn);
    });
    document.getElementById('assign-new-form').classList.add('hidden');
    document.getElementById('assign-new-name').value = '';
    document.getElementById('assign-new-day').value = '';
    document.getElementById('modal-assign').classList.remove('hidden');
  }

  function closeAssignModal(){
    document.getElementById('modal-assign').classList.add('hidden');
    pendingRawText = null;
  }

  // ---------- Confirm modal ----------
  var confirmCallback = null;
  function openConfirm(title, text, onOk){
    document.getElementById('confirm-title').textContent = title;
    document.getElementById('confirm-text').textContent = text;
    confirmCallback = onOk;
    document.getElementById('modal-confirm').classList.remove('hidden');
  }
  function closeConfirm(){
    document.getElementById('modal-confirm').classList.add('hidden');
    confirmCallback = null;
  }

  // ---------- Toast ----------
  var toastTimer = null;
  function showToast(msg){
    var t = document.getElementById('toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function(){ t.hidden = true; }, 2200);
  }

  function clearEntryInput(){
    var input = document.getElementById('input-entry');
    input.value = '';
    input.focus();
  }

  // ---------- Event wiring ----------
  document.getElementById('form-entry').addEventListener('submit', function(e){
    e.preventDefault();
    var input = document.getElementById('input-entry');
    var raw = input.value;
    if(!raw || !raw.trim()) return;
    var match = findMatch(raw);
    if(match){
      addItemToSupplier(match.supplier.id, match.displayKeyword);
      showToast('"'+raw.trim()+'" → '+match.supplier.name+' listesine eklendi');
      clearEntryInput();
    } else {
      openAssignModal(raw);
    }
  });

  document.getElementById('btn-menu').addEventListener('click', openMenu);
  document.getElementById('btn-menu-close').addEventListener('click', closeMenu);
  document.getElementById('menu-overlay').addEventListener('click', function(e){
    if(e.target.id === 'menu-overlay') closeMenu();
  });
  document.querySelectorAll('.menu-item').forEach(function(btn){
    btn.addEventListener('click', function(){
      closeMenu();
      showScreen(btn.getAttribute('data-goto'));
    });
  });
  document.querySelectorAll('[data-back]').forEach(function(btn){
    btn.addEventListener('click', function(){ showScreen(btn.getAttribute('data-back')); });
  });

  // Assign modal wiring
  document.getElementById('btn-assign-cancel').addEventListener('click', closeAssignModal);
  document.getElementById('btn-assign-new-toggle').addEventListener('click', function(){
    document.getElementById('assign-new-form').classList.toggle('hidden');
  });
  document.getElementById('btn-assign-new-save').addEventListener('click', function(){
    var name = document.getElementById('assign-new-name').value.trim();
    if(!name){ document.getElementById('assign-new-name').focus(); return; }
    var day = document.getElementById('assign-new-day').value;
    var sup = createSupplier(name, day);
    addKeywordToSupplier(sup.id, pendingRawText);
    addItemToSupplier(sup.id, pendingRawText);
    showToast('"'+pendingRawText.trim()+'" → '+sup.name+' listesine eklendi');
    closeAssignModal();
    clearEntryInput();
  });

  // Add supplier modal wiring
  document.getElementById('btn-add-supplier').addEventListener('click', function(){
    document.getElementById('new-supplier-name').value = '';
    document.getElementById('new-supplier-day').value = '';
    document.getElementById('modal-add-supplier').classList.remove('hidden');
  });
  document.getElementById('btn-cancel-new-supplier').addEventListener('click', function(){
    document.getElementById('modal-add-supplier').classList.add('hidden');
  });
  document.getElementById('btn-save-new-supplier').addEventListener('click', function(){
    var name = document.getElementById('new-supplier-name').value.trim();
    if(!name){ document.getElementById('new-supplier-name').focus(); return; }
    var day = document.getElementById('new-supplier-day').value;
    createSupplier(name, day);
    document.getElementById('modal-add-supplier').classList.add('hidden');
    renderSuppliersOverview();
    showToast('Tedarikçi eklendi');
  });

  // Confirm modal wiring
  document.getElementById('btn-confirm-ok').addEventListener('click', function(){
    var cb = confirmCallback;
    closeConfirm();
    if(cb) cb();
  });
  document.getElementById('btn-confirm-cancel').addEventListener('click', closeConfirm);

  // Delete supplier
  document.getElementById('btn-delete-supplier').addEventListener('click', function(){
    var sup = getSupplier(currentSupplierId);
    if(!sup) return;
    openConfirm(
      'Tedarikçi silinsin mi?',
      sup.name + ' ve ona bağlı tüm kelimeler ile eksik listesi silinecek. Bu işlem geri alınamaz.',
      function(){ deleteSupplier(sup.id); showScreen('suppliers'); showToast('Tedarikçi silindi'); }
    );
  });

  // ---------- Service worker ----------
  if('serviceWorker' in navigator){
    window.addEventListener('load', function(){
      navigator.serviceWorker.register('sw.js').catch(function(){});
    });
  }

  // ---------- Init ----------
  showScreen('home');
})();
