// 기본 데이터 및 로컬스토리지 연동
const defaultDishes = [
    { id: 101, category: "menu", name: "한돈 돼지 수육 & 겉절이", originalPrice: 15000, price: 12000, img: "https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=400&q=80" },
    { id: 102, category: "menu", name: "시골 돼지 김치찌개 (2인분)", originalPrice: 10000, price: 8500, img: "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=400&q=80" },
    { id: 103, category: "menu", name: "영양 만점 콩자반 & 시금치나물", originalPrice: 5500, price: 4500, img: "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=400&q=80" },
    { id: 201, category: "sub", name: "주 3회 실속 알뜰 식단플랜 (월)", originalPrice: 99000, price: 89000, img: "https://images.unsplash.com/photo-1505253716362-afaea1d3d1af?auto=format&fit=crop&w=400&q=80" },
    { id: 301, category: "lunch", name: "수제 제육볶음 정식 도시락", originalPrice: 11000, price: 9500, img: "https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&w=400&q=80" }
];

let dishes = JSON.parse(localStorage.getItem('customDishes')) || defaultDishes;
let currentUser = JSON.parse(localStorage.getItem('currentUser')) || null;
let users = JSON.parse(localStorage.getItem('users')) || [];
let orders = JSON.parse(localStorage.getItem('orders')) || [];
let chargeRequests = JSON.parse(localStorage.getItem('chargeRequests')) || [];
let cart = [];
let isSignup = false;

// 메인 UI/UX 및 배너 설정 (실시간 바인딩)
let heroSettings = JSON.parse(localStorage.getItem('heroSettings')) || {
    siteTitle: "집반찬 - 매일 아침 따뜻하게 올려지는 우리 가족 반찬",
    hero1Badge: "MONTHLY MEAL MENU",
    hero1Title: "바쁜 일상, 따뜻하게 올려지는<br>월간 새벽 아침 배달 메뉴판",
    hero1Desc: "매일 아침 집 앞 보온 박스에 전달되는 11월·12월 식단표를 확인해보세요.",
    hero1Btn: "📅 월간 배달 식단표 보기 →",
    hero1Bg: "",
    hero2Badge: "DAILY INSTANT DELIVERY",
    hero2Title: "오늘 조리된 따뜻한 수제 반찬<br>즉시 무료 배송 서비스",
    hero2Desc: "지금 주문하시면 1시간 내 따뜻하게 집 문 앞까지 전달해 드립니다.",
    hero2Btn: "🚀 오늘의 반찬 둘러보기 →",
    hero2Bg: ""
};

// 순수 이미지 팝업 설정
let popupSettings = JSON.parse(localStorage.getItem('popupSettings')) || {
    img: "https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=600&q=600"
};

let promoSettings = JSON.parse(localStorage.getItem('promoSettings')) || { 
    welcomePoint: 0,
    recommenderPoint: 1000,
    chargeBonusRate: 10 
};

let categoryLayouts = JSON.parse(localStorage.getItem('categoryLayouts')) || { menu: 'grid-auto', sub: 'grid-auto', lunch: 'grid-auto' };
let categoryNames = JSON.parse(localStorage.getItem('categoryNames')) || { 
    intro: '홈', 
    calendar: '📅 월간 식단표',
    menu: '오늘의 반찬', 
    sub: '🔄 반찬 정기구독', 
    lunch: '🍱 프리미엄 도시락' 
};

// 월별 메뉴 데이터
let monthlyMenus = JSON.parse(localStorage.getItem('monthlyMenus')) || {
    "2026-11-10": "한돈 수육 & 겉절이",
    "2026-11-11": "시골 돼지 김치찌개",
    "2026-11-12": "소불고기 & 시금치나물",
    "2026-12-01": "전복 미역국 & 계란말이"
};

let tempUploadedDishImg = "";
let tempUploadedHero1Bg = heroSettings.hero1Bg || "";
let tempUploadedHero2Bg = heroSettings.hero2Bg || "";
let tempUploadedPopupImg = popupSettings.img || "";
let currentCalendarViewMonth = 11;

// 초기화
function init() {
    checkMainPopup();
    applyHeroSettings();
    applyCategorySettings();
    renderTopUserMenu();
    renderHeaderUtil();
    renderAllCategories();
    renderMonthlyCalendar(2026, currentCalendarViewMonth);
    renderMypage();
    renderAdmin();
    renderFloatingCart();
}

// 팝업 제어 및 저장 동기화
function checkMainPopup() {
    const hideUntil = localStorage.getItem('hidePopupUntil');
    const now = new Date().getTime();

    if (!hideUntil || now > parseInt(hideUntil)) {
        if (popupSettings.img) {
            document.getElementById('popup-pure-img-element').src = popupSettings.img;
            document.getElementById('main-popup-overlay').style.display = 'flex';
        }
    }
}

function closeMainPopup() {
    const isHideToday = document.getElementById('hide-popup-today').checked;
    if (isHideToday) {
        const expiryTime = new Date().getTime() + (24 * 60 * 60 * 1000); // 24시간
        localStorage.setItem('hidePopupUntil', expiryTime);
    }
    document.getElementById('main-popup-overlay').style.display = 'none';
}

function handlePopupImgUpload(e) {
    const file = e.target.files[0];
    if (file) {
        const reader = new FileReader();
        reader.onload = function(evt) {
            tempUploadedPopupImg = evt.target.result;
            popupSettings.img = tempUploadedPopupImg;
            alert("📷 팝업 이미지 파일이 첨부되었습니다! [저장하기]를 누르면 즉시 적용됩니다.");
        };
        reader.readAsDataURL(file);
    }
}

function savePopupSettings() {
    if (tempUploadedPopupImg) {
        popupSettings.img = tempUploadedPopupImg;
        localStorage.setItem('popupSettings', JSON.stringify(popupSettings));
        alert('📢 새 팝업 이미지가 즉시 저장되어 방문자 팝업으로 변경되었습니다!');
        checkMainPopup();
    } else {
        alert('새 팝업 이미지 파일(JPG/PNG)을 먼저 선택해 주세요.');
    }
}

// 달력 식단표 렌더링
function renderMonthlyCalendar(year, month) {
    currentCalendarViewMonth = month;
    const titleElem = document.getElementById('calendar-month-title');
    if (titleElem) titleElem.innerText = `📅 ${year}년 ${month}월 아침 배달 식단표`;

    const grid = document.getElementById('calendar-grid-cells');
    if (!grid) return;

    const daysInMonth = new Date(year, month, 0).getDate();
    const firstDayIndex = new Date(year, month - 1, 1).getDay();

    let html = '';

    for (let i = 0; i < firstDayIndex; i++) {
        html += `<div class="calendar-cell" style="background:#F9F9F9;"></div>`;
    }

    for (let d = 1; d <= daysInMonth; d++) {
        const dateKey = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        const menuText = monthlyMenus[dateKey] || '기본 당일 수제 반찬';

        html += `
            <div class="calendar-cell">
                <div class="date-num">${d}일</div>
                <div class="menu-text">${menuText}</div>
            </div>
        `;
    }

    grid.innerHTML = html;
}

function switchCalendarMonth(month) {
    renderMonthlyCalendar(2026, month);
}

function saveMonthlyMenuAdmin() {
    const dateStr = document.getElementById('admin-menu-date').value;
    const menuStr = document.getElementById('admin-menu-text').value.trim();

    if (!dateStr || !menuStr) return alert('날짜와 반찬 메뉴명을 모두 입력해 주세요.');

    monthlyMenus[dateStr] = menuStr;
    localStorage.setItem('monthlyMenus', JSON.stringify(monthlyMenus));
    alert(`📅 [${dateStr}] 일자 식단이 성공적으로 등록되었습니다.`);

    const monthNum = parseInt(dateStr.split('-')[1]);
    renderMonthlyCalendar(2026, monthNum);
}

// 카카오 우편번호 자동 입력
function execDaumPostcodeDirect() {
    new daum.Postcode({
        oncomplete: function(data) {
            const zipcode = data.zonecode;
            const address = data.roadAddress || data.jibunAddress;
            
            document.getElementById('auth-zipcode').value = zipcode;
            document.getElementById('auth-road-address').value = address;
            
            setTimeout(() => {
                document.getElementById('auth-detail-address').focus();
            }, 150);
        }
    }).open();
}

// 장바구니 및 주문 결제
function addToCart(itemId) {
    const item = dishes.find(d => d.id === itemId);
    if (item) {
        cart.push(item);
        renderFloatingCart();
    }
}

function removeCartItem(index) {
    cart.splice(index, 1);
    renderFloatingCart();
}

function renderFloatingCart() {
    const floatBar = document.getElementById('floating-cart-bar');
    const previewBox = document.getElementById('cart-items-preview-box');
    if (!floatBar) return;

    if (cart.length > 0) {
        floatBar.style.display = 'flex';
        document.getElementById('float-cart-count').innerText = cart.length;
        const total = cart.reduce((sum, item) => sum + item.price, 0);
        document.getElementById('float-cart-total').innerText = total.toLocaleString() + '원';

        previewBox.innerHTML = cart.map((item, idx) => `
            <div class="cart-item-chip">
                <span>🍱 ${item.name} (${item.price.toLocaleString()}원)</span>
                <span class="btn-del-chip" onclick="removeCartItem(${idx})">✕</span>
            </div>
        `).join('');
    } else {
        floatBar.style.display = 'none';
    }
}

function openCheckoutModal() {
    if (!currentUser) {
        alert('주문을 위해 먼저 로그인해 주세요.');
        openAuthModal();
        return;
    }
    if (cart.length === 0) return alert('장바구니가 비어 있습니다.');

    const summary = document.getElementById('modal-cart-summary');
    const total = cart.reduce((sum, item) => sum + item.price, 0);
    summary.innerHTML = `
        <p><strong>주문 품목:</strong> ${cart.map(c => c.name).join(', ')}</p>
        <p style="font-size:16px; margin-top:6px;"><strong>총 결제 금액:</strong> <span style="color:#FF5722; font-weight:bold;">${total.toLocaleString()}원</span> (보유 마일리지: ${(currentUser.mileage||0).toLocaleString()}P)</p>
    `;
    document.getElementById('checkout-modal-overlay').style.display = 'flex';
}

function closeCheckoutModal() {
    document.getElementById('checkout-modal-overlay').style.display = 'none';
}

function toggleDeliveryTimeSelect() {
    const type = document.getElementById('modal-delivery-type').value;
    document.getElementById('scheduled-time-box').style.display = (type === 'scheduled') ? 'block' : 'none';
}

function processFinalOrder() {
    const payMethod = document.getElementById('modal-payment-method').value;
    const delType = document.getElementById('modal-delivery-type').value;
    const delTime = delType === 'scheduled' ? document.getElementById('modal-delivery-time').value : '🚀 즉시 바로배달';
    const memo = document.getElementById('modal-delivery-memo').value || '요청사항 없음';
    const total = cart.reduce((sum, item) => sum + item.price, 0);
    const todayStr = new Date().toISOString().split('T')[0]; // YYYY-MM-DD

    if (payMethod === 'mileage' && (currentUser.mileage || 0) < total) {
        alert('보유 마일리지가 부족합니다. 마이페이지에서 충전해 주세요.');
        closeCheckoutModal();
        switchTab(document.querySelectorAll('.nav-item')[5], 'mypage');
        return;
    }

    if (payMethod === 'mileage') currentUser.mileage -= total;

    const newOrder = {
        id: Date.now(),
        date: new Date().toLocaleString('ko-KR'),
        orderDateOnly: todayStr,
        userName: currentUser.name || currentUser.username,
        phone: currentUser.phone || '미입력',
        deliveryTime: `[${delType === 'immediate' ? '바로배달' : '예약배달'}] ${delTime}`,
        fullAddress: `(${currentUser.zipcode || '00000'}) ${currentUser.roadAddress || ''} ${currentUser.detailAddress || ''}`,
        items: cart.map(c => c.name).join(', '),
        totalPrice: total,
        payMethod: payMethod === 'mileage' ? '마일리지결제' : '현장카드결제',
        memo: memo
    };

    orders.unshift(newOrder);
    localStorage.setItem('orders', JSON.stringify(orders));
    updateUserData();

    cart = [];
    renderFloatingCart();
    closeCheckoutModal();
    alert(`🎉 주문이 완료되었습니다!\n${newOrder.deliveryTime} 시간대에 맞춰 배달됩니다.`);
    switchTab(document.querySelectorAll('.nav-item')[5], 'mypage');
}

// 히어로 배너 실시간 파일 업로드
function handleHero1BgUpload(e) {
    const file = e.target.files[0];
    if (file) {
        const reader = new FileReader();
        reader.onload = function(evt) {
            tempUploadedHero1Bg = evt.target.result;
            heroSettings.hero1Bg = tempUploadedHero1Bg;
            alert("📷 배너 1 이미지 선택 완료! [수정하기]를 누르면 즉시 화면에 반영됩니다.");
        };
        reader.readAsDataURL(file);
    }
}

function handleHero2BgUpload(e) {
    const file = e.target.files[0];
    if (file) {
        const reader = new FileReader();
        reader.onload = function(evt) {
            tempUploadedHero2Bg = evt.target.result;
            heroSettings.hero2Bg = tempUploadedHero2Bg;
            alert("📷 배너 2 이미지 선택 완료! [수정하기]를 누르면 즉시 화면에 반영됩니다.");
        };
        reader.readAsDataURL(file);
    }
}

// 히어로 배너 실시간 저장 및 렌더링
function saveHeroSettings() {
    const siteTitle = document.getElementById('admin-site-title').value.trim();
    
    const h1Badge = document.getElementById('admin-hero1-badge').value.trim();
    const h1Title = document.getElementById('admin-hero1-title').value.trim();
    const h1Desc = document.getElementById('admin-hero1-desc').value.trim();

    const h2Badge = document.getElementById('admin-hero2-badge').value.trim();
    const h2Title = document.getElementById('admin-hero2-title').value.trim();
    const h2Desc = document.getElementById('admin-hero2-desc').value.trim();

    if (siteTitle) heroSettings.siteTitle = siteTitle;
    
    if (h1Badge) heroSettings.hero1Badge = h1Badge;
    if (h1Title) heroSettings.hero1Title = h1Title;
    if (h1Desc) heroSettings.hero1Desc = h1Desc;
    if (tempUploadedHero1Bg) heroSettings.hero1Bg = tempUploadedHero1Bg;

    if (h2Badge) heroSettings.hero2Badge = h2Badge;
    if (h2Title) heroSettings.hero2Title = h2Title;
    if (h2Desc) heroSettings.hero2Desc = h2Desc;
    if (tempUploadedHero2Bg) heroSettings.hero2Bg = tempUploadedHero2Bg;

    localStorage.setItem('heroSettings', JSON.stringify(heroSettings));
    applyHeroSettings();
    alert('🎨 메인 화면의 텍스트와 이미지 배너가 즉시 저장 및 실시간 반영되었습니다!');
}

function applyHeroSettings() {
    if (heroSettings.siteTitle) {
        document.getElementById('site-page-title').innerText = heroSettings.siteTitle;
        document.getElementById('site-logo-text').innerText = heroSettings.siteTitle.split('-')[0].trim();
    }
    
    if (heroSettings.hero1Badge) document.getElementById('hero1-badge-text').innerText = heroSettings.hero1Badge;
    if (heroSettings.hero1Title) document.getElementById('hero1-title-text').innerHTML = heroSettings.hero1Title;
    if (heroSettings.hero1Desc) document.getElementById('hero1-desc-text').innerText = heroSettings.hero1Desc;
    if (heroSettings.hero1Bg) {
        document.getElementById('hero1-banner-element').style.backgroundImage = `linear-gradient(rgba(0,0,0,0.45), rgba(0,0,0,0.45)), url('${heroSettings.hero1Bg}')`;
    }

    if (heroSettings.hero2Badge) document.getElementById('hero2-badge-text').innerText = heroSettings.hero2Badge;
    if (heroSettings.hero2Title) document.getElementById('hero2-title-text').innerHTML = heroSettings.hero2Title;
    if (heroSettings.hero2Desc) document.getElementById('hero2-desc-text').innerText = heroSettings.hero2Desc;
    if (heroSettings.hero2Bg) {
        document.getElementById('hero2-banner-element').style.backgroundImage = `linear-gradient(rgba(0,0,0,0.45), rgba(0,0,0,0.45)), url('${heroSettings.hero2Bg}')`;
    }
}

// 카테고리 설정
function loadCategoryDetailToEdit() {
    const target = document.getElementById('edit-cat-target').value;
    document.getElementById('edit-cat-name').value = categoryNames[target] || '';
    if (categoryLayouts[target]) {
        document.getElementById('edit-cat-layout').value = categoryLayouts[target];
    }
}

function saveCategoryLayoutSettings() {
    const target = document.getElementById('edit-cat-target').value;
    const newName = document.getElementById('edit-cat-name').value.trim();
    const newLayout = document.getElementById('edit-cat-layout').value;

    if (newName) categoryNames[target] = newName;
    if (target !== 'intro' && target !== 'calendar') categoryLayouts[target] = newLayout;

    localStorage.setItem('categoryNames', JSON.stringify(categoryNames));
    localStorage.setItem('categoryLayouts', JSON.stringify(categoryLayouts));
    applyCategorySettings();
    alert('⚙️ 상단 탭 카테고리 명칭이 적용되었습니다.');
}

function applyCategorySettings() {
    const navItems = document.querySelectorAll('.nav-container .nav-item');
    if (navItems.length >= 5) {
        navItems[0].innerText = categoryNames.intro || '홈';
        navItems[1].innerText = categoryNames.calendar || '📅 월간 식단표';
        navItems[2].innerText = categoryNames.menu || '오늘의 반찬';
        navItems[3].innerText = categoryNames.sub || '🔄 반찬 정기구독';
        navItems[4].innerText = categoryNames.lunch || '🍱 프리미엄 도시락';
    }

    Object.keys(categoryLayouts).forEach(cat => {
        const gridElem = document.getElementById(`${cat}-grid`);
        if (gridElem) gridElem.className = categoryLayouts[cat] === 'grid-auto' ? `${cat}-grid` : categoryLayouts[cat];
    });
}

// 프로모션 마일리지 저장
function savePromoSettings() {
    const welPoint = parseInt(document.getElementById('promo-welcome-point').value);
    const recPoint = parseInt(document.getElementById('promo-recommender-point').value);
    const rate = parseInt(document.getElementById('promo-charge-bonus-rate').value);

    if (!isNaN(welPoint)) promoSettings.welcomePoint = welPoint;
    if (!isNaN(recPoint)) promoSettings.recommenderPoint = recPoint;
    if (!isNaN(rate)) promoSettings.chargeBonusRate = rate;

    localStorage.setItem('promoSettings', JSON.stringify(promoSettings));
    alert('🎁 프로모션 마일리지 설정이 저장되었습니다.');
}

// 반찬 관리
function handleDishImgUpload(e) {
    const file = e.target.files[0];
    if (file) {
        const reader = new FileReader();
        reader.onload = function(evt) {
            tempUploadedDishImg = evt.target.result;
            alert("📷 반찬 사진 파일이 첨부되었습니다!");
        };
        reader.readAsDataURL(file);
    }
}

function addNewDishWithFile() {
    if (!currentUser || currentUser.username !== 'admin') return;

    const name = document.getElementById('new-item-name').value.trim();
    const originalPrice = parseInt(document.getElementById('new-item-original-price').value) || 0;
    const price = parseInt(document.getElementById('new-item-price').value);
    const category = document.getElementById('new-item-category').value;

    const finalImg = tempUploadedDishImg || "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=400&q=80";

    if (!name || isNaN(price)) return alert('반찬 이름과 올바른 가격을 입력하세요.');

    const newDish = { id: Date.now(), category, name, originalPrice, price, img: finalImg };
    dishes.push(newDish);
    localStorage.setItem('customDishes', JSON.stringify(dishes));

    alert(`🎉 [${name}] 반찬이 정상 등록되었습니다!`);
    tempUploadedDishImg = "";
    document.getElementById('new-item-name').value = '';
    document.getElementById('new-item-original-price').value = '';
    document.getElementById('new-item-price').value = '';

    renderAllCategories();
    renderAdmin();
}

function deleteDish(dishId) {
    if (!currentUser || currentUser.username !== 'admin') return;
    if (confirm('해당 반찬을 삭제하시겠습니까?')) {
        dishes = dishes.filter(d => d.id !== dishId);
        localStorage.setItem('customDishes', JSON.stringify(dishes));
        renderAllCategories();
        renderAdmin();
    }
}

function renderAllCategories() {
    const menus = dishes.filter(d => d.category === 'menu');
    const subs = dishes.filter(d => d.category === 'sub');
    const lunches = dishes.filter(d => d.category === 'lunch');

    document.getElementById('menu-grid').innerHTML = menus.map(d => createItemCardHTML(d)).join('');
    document.getElementById('sub-grid').innerHTML = subs.map(d => createItemCardHTML(d)).join('');
    document.getElementById('lunch-grid').innerHTML = lunches.map(d => createItemCardHTML(d)).join('');
}

function createItemCardHTML(item) {
    const strikeHTML = (item.originalPrice && item.originalPrice > item.price) 
        ? `<span class="original-price-strike">${item.originalPrice.toLocaleString()}원</span>` : '';
    return `
        <div class="menu-card">
            <img src="${item.img}" class="menu-img" alt="${item.name}" onerror="this.src='https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=400&q=80'">
            <div class="menu-details">
                <div class="menu-title">${item.name}</div>
                <div class="menu-price">${strikeHTML}${item.price.toLocaleString()}원</div>
                <button class="btn-add" onclick="addToCart(${item.id})">장바구니 담기</button>
            </div>
        </div>
    `;
}

// 일자별 배송 건수 및 스마트 날짜 필터링 관리자 렌더링
function filterAdminOrderList() {
    const dateFilter = document.getElementById('admin-order-date-filter').value;
    const tbody = document.getElementById('admin-order-list');
    
    let filteredOrders = [...orders];

    if (dateFilter) {
        filteredOrders = filteredOrders.filter(o => {
            if (o.orderDateOnly) return o.orderDateOnly === dateFilter;
            return o.date && o.date.includes(dateFilter.replace(/-/g, '.'));
        });
    }

    const sortedOrders = filteredOrders.sort((a,b) => b.id - a.id);

    tbody.innerHTML = sortedOrders.length === 0 
        ? '<tr><td colspan="7" style="text-align:center; color:#888;">해당 날짜의 배송 요청 주문이 없습니다.</td></tr>' 
        : sortedOrders.map(o => `
            <tr>
                <td>${o.date}</td>
                <td><strong>${o.userName}</strong></td>
                <td>${o.phone}</td>
                <td><strong style="color:#FF5722;">${o.deliveryTime}</strong></td>
                <td>${o.fullAddress || '(주소미입력)'}</td>
                <td>${o.items}</td>
                <td><strong>${o.totalPrice.toLocaleString()}원</strong> (${o.payMethod||'마일리지'})</td>
            </tr>
        `).join('');
}

function clearAdminOrderDateFilter() {
    document.getElementById('admin-order-date-filter').value = '';
    filterAdminOrderList();
}

function filterAdminUserList() {
    const query = document.getElementById('admin-user-search-input').value.toLowerCase().trim();
    const tbody = document.getElementById('admin-user-info-list');
    
    const filteredUsers = users.filter(u => 
        (u.name && u.name.toLowerCase().includes(query)) || 
        (u.phone && u.phone.includes(query)) ||
        (u.username && u.username.toLowerCase().includes(query))
    );

    tbody.innerHTML = filteredUsers.length === 0 ? '<tr><td colspan="6" style="text-align:center; color:#888;">검색 결과가 없습니다.</td></tr>' : filteredUsers.map(u => `
        <tr>
            <td><strong>${u.username}</strong></td>
            <td>${u.name}</td>
            <td>${u.phone}</td>
            <td>${u.emergencyPhone || '-'}</td>
            <td>(${u.zipcode || '-'}) ${u.roadAddress || ''} ${u.detailAddress || ''}</td>
            <td><strong style="color:var(--primary-color);">${(u.mileage || 0).toLocaleString()} P</strong></td>
        </tr>
    `).join('');
}

function renderAdmin() {
    if (!currentUser || currentUser.username !== 'admin') return;

    document.getElementById('admin-site-title').value = heroSettings.siteTitle || '';
    document.getElementById('admin-hero1-badge').value = heroSettings.hero1Badge || '';
    document.getElementById('admin-hero1-title').value = heroSettings.hero1Title || '';
    document.getElementById('admin-hero1-desc').value = heroSettings.hero1Desc || '';

    document.getElementById('admin-hero2-badge').value = heroSettings.hero2Badge || '';
    document.getElementById('admin-hero2-title').value = heroSettings.hero2Title || '';
    document.getElementById('admin-hero2-desc').value = heroSettings.hero2Desc || '';

    document.getElementById('promo-welcome-point').value = promoSettings.welcomePoint || 0;
    document.getElementById('promo-recommender-point').value = promoSettings.recommenderPoint || 1000;
    document.getElementById('promo-charge-bonus-rate').value = promoSettings.chargeBonusRate || 10;

    // 오늘 배송 요청 건수 계산 (YYYY-MM-DD)
    const todayStr = new Date().toISOString().split('T')[0];
    const todayCount = orders.filter(o => {
        if (o.orderDateOnly) return o.orderDateOnly === todayStr;
        return o.date && o.date.includes(todayStr.replace(/-/g, '.'));
    }).length;

    const todayBadgeElem = document.getElementById('admin-today-delivery-count');
    if (todayBadgeElem) todayBadgeElem.innerText = todayCount;

    document.getElementById('admin-dish-manage-list').innerHTML = dishes.map(d => `
        <div style="display:flex; justify-content:space-between; align-items:center; padding:8px 0; border-bottom:1px solid #EEE; font-size:14px;">
            <span>[${d.category}] <strong>${d.name}</strong> (${d.price.toLocaleString()}원)</span>
            <button class="btn-header" style="padding:2px 8px; font-size:11px; color:red;" onclick="deleteDish(${d.id})">삭제</button>
        </div>
    `).join('');

    document.getElementById('admin-charge-requests-list').innerHTML = chargeRequests.length === 0 
        ? '<p style="color:#888; font-size:13px;">마일리지 충전 신청 이력이 없습니다.</p>' 
        : chargeRequests.map(r => `
            <div style="display:flex; justify-content:space-between; align-items:center; padding:10px 0; border-bottom:1px dashed #CCC; font-size:14px;">
                <div>
                    <strong>${r.name} (${r.username})</strong> | 신청금액: <span style="color:#FF5722; font-weight:bold;">${r.amount.toLocaleString()}원</span><br>
                    <span style="font-size:12px; color:#666;">입금자명: ${r.depositor} | 계좌: ${r.account} | 일시: ${r.date}</span>
                </div>
                <div>
                    ${r.status === 'approved' 
                        ? '<span style="color:green; font-weight:bold;">✅ 승인 완료</span>' 
                        : `<button class="btn-primary" style="padding:4px 12px; font-size:12px; width:auto;" onclick="approveMileageCharge(${r.id})">입금확인 & 승인</button>`}
                </div>
            </div>
        `).join('');

    filterAdminUserList();
    filterAdminOrderList();
}

function approveMileageCharge(reqId) {
    const req = chargeRequests.find(r => r.id === reqId);
    if (!req) return;

    req.status = 'approved';
    localStorage.setItem('chargeRequests', JSON.stringify(chargeRequests));

    const bonusAmount = req.amount + Math.floor(req.amount * (promoSettings.chargeBonusRate / 100));

    const targetUser = users.find(u => u.username === req.username);
    if (targetUser) {
        targetUser.mileage = (targetUser.mileage || 0) + bonusAmount;
        localStorage.setItem('users', JSON.stringify(users));
        if (currentUser && currentUser.username === targetUser.username) {
            currentUser.mileage = targetUser.mileage;
            localStorage.setItem('currentUser', JSON.stringify(currentUser));
        }
    }

    alert(`🎉 [${req.name}] 님의 ${bonusAmount.toLocaleString()}원 마일리지 승인이 완료되었습니다!`);
    renderAdmin();
}

// 탭 전환 (독립 월간 식단표 카테고리 연동)
function switchTab(el, sectionId) {
    if (sectionId === 'admin' && (!currentUser || currentUser.username !== 'admin')) {
        alert('🔒 최고 관리자(admin) 계정으로 로그인한 경우에만 접근 가능합니다.');
        return;
    }

    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
    document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
    document.getElementById('auth-modal').style.display = 'none';

    if (el) el.classList.add('active');
    document.getElementById(sectionId).classList.add('active');

    if (sectionId === 'mypage') renderMypage();
    if (sectionId === 'admin') renderAdmin();
    if (sectionId === 'calendar-page') renderMonthlyCalendar(2026, currentCalendarViewMonth);
}

function renderTopUserMenu() {
    const topMenu = document.getElementById('top-user-menu');
    if (currentUser) {
        topMenu.innerHTML = `<span><strong>${currentUser.name || currentUser.username}</strong>님 환영합니다!</span> <a onclick="logout()">로그아웃</a>`;
    } else {
        topMenu.innerHTML = `<a onclick="openAuthModal()">로그인</a> <a onclick="openAuthModal(true)">회원가입</a>`;
    }
}

function renderHeaderUtil() {
    const util = document.getElementById('header-util');
    const adminNav = document.getElementById('admin-nav');
    if (currentUser) {
        util.innerHTML = `<span>마일리지: <strong style="color:var(--primary-color);">${(currentUser.mileage || 0).toLocaleString()} P</strong></span> <button class="btn-header" onclick="logout()">로그아웃</button>`;
        adminNav.style.display = (currentUser.username === 'admin') ? 'block' : 'none';
    } else {
        util.innerHTML = `<button class="btn-header" onclick="openAuthModal()">로그인 / 회원가입</button>`;
        adminNav.style.display = 'none';
    }
}

function openAuthModal(signupMode = false) {
    document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
    document.getElementById('auth-modal').style.display = 'block';
    clearAuthForm();
    if (signupMode) { isSignup = false; toggleAuthMode(); }
}

function clearAuthForm() {
    document.getElementById('auth-username').value = '';
    document.getElementById('auth-password').value = '';
    document.getElementById('auth-name').value = '';
    document.getElementById('auth-phone').value = '';
    document.getElementById('auth-emergency-phone').value = '';
    document.getElementById('auth-zipcode').value = '';
    document.getElementById('auth-road-address').value = '';
    document.getElementById('auth-detail-address').value = '';
    document.getElementById('auth-recommender').value = '';
}

function toggleAuthMode() {
    isSignup = !isSignup;
    clearAuthForm();
    document.getElementById('auth-title').innerText = isSignup ? '정식 회원가입' : '로그인';
    document.getElementById('signup-extra-fields').style.display = isSignup ? 'block' : 'none';
    document.getElementById('auth-submit-btn').innerText = isSignup ? '가입 완료하기' : '로그인';
    document.getElementById('auth-toggle-text').innerText = isSignup ? '이미 계정이 있으신가요? 로그인' : '계정이 없으신가요? 정식 회원가입';
}

function submitAuth() {
    const username = document.getElementById('auth-username').value.trim();
    const password = document.getElementById('auth-password').value.trim();

    if (!username || !password) return alert('아이디와 비밀번호를 입력해 주세요.');

    if (isSignup) {
        const name = document.getElementById('auth-name').value.trim();
        const phone = document.getElementById('auth-phone').value.trim();
        const roadAddress = document.getElementById('auth-road-address').value.trim();
        const recommender = document.getElementById('auth-recommender').value.trim();

        if (!name || !phone || !roadAddress) return alert('성함, 연락처, 도로명 주소를 입력해 주세요.');
        if (users.find(u => u.username === username)) return alert('이미 존재하는 아이디입니다.');

        let userMileage = promoSettings.welcomePoint || 0;
        let noticeMsg = `🎉 회원가입을 축하합니다!`;

        if (recommender) {
            const targetUser = users.find(u => u.username === recommender);
            if (targetUser) {
                const recBonus = promoSettings.recommenderPoint || 1000;
                targetUser.mileage = (targetUser.mileage || 0) + recBonus;
                userMileage += recBonus;
                localStorage.setItem('users', JSON.stringify(users));
                noticeMsg += `\n🎁 추천인(${recommender}) 혜택으로 ${recBonus.toLocaleString()}P가 추가 적립되었습니다!`;
            } else {
                alert('⚠️ 입력하신 추천인 아이디가 존재하지 않아 기본 혜택만 적용됩니다.');
            }
        }

        if (userMileage > 0) {
            noticeMsg += ` (총 ${userMileage.toLocaleString()} P 적립)`;
        }

        const newUser = {
            username, password, name, phone,
            emergencyPhone: document.getElementById('auth-emergency-phone').value.trim(),
            zipcode: document.getElementById('auth-zipcode').value.trim(),
            roadAddress,
            detailAddress: document.getElementById('auth-detail-address').value.trim(),
            mileage: userMileage, isAdmin: false
        };

        users.push(newUser);
        localStorage.setItem('users', JSON.stringify(users));
        currentUser = newUser;
        alert(noticeMsg);
    } else {
        if (username === 'admin' && password === 'rlacksdn1!') {
            currentUser = { username: 'admin', name: '최고 관리자', phone: '010-0000-0000', roadAddress: '본사', isAdmin: true, mileage: 999999 };
        } else {
            const user = users.find(u => u.username === username && u.password === password);
            if (!user) return alert('아이디 또는 비밀번호가 틀렸습니다.');
            currentUser = user;
        }
    }

    localStorage.setItem('currentUser', JSON.stringify(currentUser));
    renderHeaderUtil();
    renderTopUserMenu();
    switchTab(document.querySelectorAll('.nav-item')[0], 'intro');
}

function renderMypage() {
    const container = document.getElementById('mypage-content');
    if (!currentUser) {
        container.innerHTML = `<div style="text-align:center; padding:40px 0;"><p style="color:#666;">로그인 후 조회가 가능합니다.</p><button class="btn-primary" style="max-width:220px; margin-top:15px;" onclick="openAuthModal()">로그인 / 회원가입</button></div>`;
        return;
    }

    const myOrders = orders.filter(o => o.userName === (currentUser.name || currentUser.username));
    const myRequests = chargeRequests.filter(r => r.username === currentUser.username);

    container.innerHTML = `
        <div style="background:var(--gray-bg); padding:20px; border-radius:12px; margin-bottom:25px;">
            <h3>👋 안녕하세요, <strong>${currentUser.name || currentUser.username}</strong>님!</h3>
            <p style="font-size:14px; color:#555; margin-top:8px;">📱 연락처: ${currentUser.phone} (비상: ${currentUser.emergencyPhone || '미입력'})</p>
            <p style="font-size:14px; color:#555;">🏠 배송지: (${currentUser.zipcode || '-'}) ${currentUser.roadAddress || ''} ${currentUser.detailAddress || ''}</p>
            <p style="font-size:16px; margin-top:10px;">💰 보유 마일리지: <strong style="color:var(--primary-color); font-size:20px;">${(currentUser.mileage || 0).toLocaleString()} P</strong></p>
        </div>

        <div style="background:#FFF; border:1px solid #E0E0E0; padding:20px; border-radius:12px; margin-bottom:30px;">
            <h3>💳 마일리지 계좌이체 충전 신청</h3>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; margin:10px 0;">
                <input type="text" id="charge-depositor" class="form-control" placeholder="입금자 성함 *">
                <input type="text" id="charge-account" class="form-control" placeholder="입금한/입금할 계좌번호 *">
            </div>
            <div style="display:flex; gap:10px;">
                <select id="charge-amount-select" class="form-control" style="flex:1;">
                    <option value="10000">10,000원 (+${promoSettings.chargeBonusRate}% 추가적립)</option>
                    <option value="30000">30,000원 (+${promoSettings.chargeBonusRate}% 추가적립)</option>
                    <option value="50000">50,000원 (+${promoSettings.chargeBonusRate}% 추가적립)</option>
                </select>
                <button class="btn-primary" style="width:140px;" onclick="requestMileageCharge()">충전 신청하기</button>
            </div>
            <h4 style="margin-top:20px; margin-bottom:8px;">나의 충전 신청 내역</h4>
            ${myRequests.map(r => `<li>[${r.date}] ${r.amount.toLocaleString()}원 ➔ <strong>${r.status === 'approved' ? '<span style="color:green;">승인 완료</span>' : '<span style="color:orange;">입금 확인 대기중</span>'}</strong></li>`).join('')}
        </div>

        <div>
            <h3>📦 나의 배달 주문 내역</h3>
            <table>
                <thead><tr><th>주문일시</th><th>배송시간</th><th>주문 상품</th><th>결제 금액</th></tr></thead>
                <tbody>${myOrders.map(o => `<tr><td>${o.date}</td><td>${o.deliveryTime}</td><td>${o.items}</td><td><strong>${o.totalPrice.toLocaleString()}원</strong></td></tr>`).join('')}</tbody>
            </table>
        </div>
    `;
}

function requestMileageCharge() {
    const depositor = document.getElementById('charge-depositor').value.trim();
    const account = document.getElementById('charge-account').value.trim();
    const amount = parseInt(document.getElementById('charge-amount-select').value);

    if (!depositor || !account) return alert('입금자 성함과 계좌번호를 모두 입력해 주세요.');

    chargeRequests.unshift({
        id: Date.now(), username: currentUser.username, name: currentUser.name || currentUser.username,
        depositor, account, amount, date: new Date().toLocaleString('ko-KR'), status: 'pending'
    });

    localStorage.setItem('chargeRequests', JSON.stringify(chargeRequests));
    alert('🎉 마일리지 충전 신청이 완료되었습니다!');
    renderMypage();
}

function updateUserData() {
    localStorage.setItem('currentUser', JSON.stringify(currentUser));
    const idx = users.findIndex(u => u.username === currentUser.username);
    if (idx !== -1) { users[idx] = currentUser; localStorage.setItem('users', JSON.stringify(users)); }
}

function logout() {
    currentUser = null;
    localStorage.removeItem('currentUser');
    renderHeaderUtil();
    renderTopUserMenu();
    alert('로그아웃 되었습니다.');
    switchTab(document.querySelectorAll('.nav-item')[0], 'intro');
}

init();