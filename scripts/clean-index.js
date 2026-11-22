const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, '..', 'public', 'index.html');
let html = fs.readFileSync(filePath, 'utf8');

// Find the script using a robust regular expression
const regex = /<script>\s*\/\/\s*Interactive format switcher/gi;
const match = regex.exec(html);

if (!match) {
    console.error('Marker not found in index.html!');
    process.exit(1);
}

const splitIndex = match.index;

// Extract everything before the marker
const header = html.substring(0, splitIndex);

// Define our clean upgraded script
const cleanScript = `    <script>
        // Interactive format switcher
        window.switchShowcaseFormat = function(formatId) {
            // Hide all views
            document.querySelectorAll('.showcase-panel').forEach(panel => panel.classList.add('hidden'));
            // Show active view
            document.getElementById(\`showcase-view-\${formatId}\`).classList.remove('hidden');

            // Reset tab button borders and states
            for (let i = 1; i <= 3; i++) {
                const btn = document.getElementById(\`btn-format-\${i}\`);
                if (btn) {
                    if (i === formatId) {
                        btn.classList.add('border-primary', 'bg-primary/10');
                        btn.classList.remove('border-transparent', 'hover:bg-white/5');
                        const icon = btn.querySelector('.material-symbols-outlined');
                        if (icon) icon.classList.add('text-primary');
                    } else {
                        btn.classList.remove('border-primary', 'bg-primary/10');
                        btn.classList.add('border-transparent', 'hover:bg-white/5');
                        const icon = btn.querySelector('.material-symbols-outlined');
                        if (icon) icon.classList.remove('text-primary');
                    }
                }
            }
        };

        // Active shopping cart logic inside the mock smartphone view
        let demoQuantities = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0 };
        const demoPrices = { 1: 225, 2: 280, 3: 380, 4: 195, 5: 260, 6: 120, 7: 190 };
        let demoModifierCost = 0;
        let pendingUpsellItemId = null;

        // Live Clock Status Bar
        function updateMockPhoneTime() {
            const timeEl = document.getElementById('live-phone-time');
            if (timeEl) {
                const now = new Date();
                let hours = now.getHours();
                let minutes = now.getMinutes();
                minutes = minutes < 10 ? '0' + minutes : minutes;
                timeEl.textContent = \`\${hours}:\s\${minutes}\`;
            }
        }
        setInterval(updateMockPhoneTime, 15000);
        updateMockPhoneTime();

        // Dynamic Island Animation
        window.animateDynamicIsland = function(message, iconName = 'shopping_cart') {
            const island = document.getElementById('iphone-dynamic-island');
            const content = document.getElementById('dynamic-island-content');
            if (!island || !content) return;

            island.classList.add('expanded');
            
            setTimeout(() => {
                content.innerHTML = \`
                    <span class="material-symbols-outlined text-green-400 text-[10px] shrink-0" style="font-variation-settings: 'FILL' 1;">\${iconName}</span>
                    <span class="truncate max-w-[140px] text-white leading-none mt-[1px] font-black">\${message}</span>
                \`;
                content.classList.remove('hidden');
                content.classList.add('flex');
            }, 120);

            // Shrink back after 2.5 seconds
            setTimeout(() => {
                content.classList.add('hidden');
                content.classList.remove('flex');
                island.classList.remove('expanded');
            }, 2400);
        };

        // Modifiers / Upsell modal triggers
        window.openMockUpsellDrawer = function(itemId) {
            pendingUpsellItemId = itemId;
            const drawer = document.getElementById('mock-upsell-drawer');
            if (drawer) {
                // Clear previous checklist values
                document.getElementById('mod-cheese').checked = false;
                document.getElementById('mod-naan').checked = false;
                
                drawer.classList.add('open');
                playWarmChime();
            }
        };

        window.closeUpsellDrawer = function(addWithPairing) {
            const drawer = document.getElementById('mock-upsell-drawer');
            if (drawer) drawer.classList.remove('open');

            if (pendingUpsellItemId) {
                demoQuantities[pendingUpsellItemId] = 1;
                const qtyLabel = document.getElementById(\`demo-item-\${pendingUpsellItemId}-qty\`);
                if (qtyLabel) qtyLabel.textContent = '1';

                if (addWithPairing) {
                    let modPrice = 0;
                    let hasCheese = document.getElementById('mod-cheese').checked;
                    let hasNaan = document.getElementById('mod-naan').checked;
                    
                    if (hasCheese) modPrice += 40;
                    if (hasNaan) modPrice += 85;
                    
                    demoModifierCost += modPrice;
                    animateDynamicIsland("Added with pairing! 🥟🧀", "celebration");
                } else {
                    animateDynamicIsland("Added Butter Chicken!", "check_circle");
                }

                updateDemoCart();
                playDoubleChime();
                pendingUpsellItemId = null;
            }
        };

        window.adjustDemoQty = function(itemId, change) {
            // If adding Butter Chicken for the first time, trigger the upsell drawer!
            if (itemId === 3 && demoQuantities[3] === 0 && change > 0) {
                openMockUpsellDrawer(itemId);
                return;
            }

            const oldQty = demoQuantities[itemId];
            demoQuantities[itemId] = Math.max(0, demoQuantities[itemId] + change);
            const qtyLabel = document.getElementById(\`demo-item-\${itemId}-qty\`);
            if (qtyLabel) qtyLabel.textContent = demoQuantities[itemId];

            if (change > 0) {
                playWarmChime();
                const names = { 1: "Paneer Tikka", 2: "Chicken Kebab", 4: "Hara Bhara Kebab", 5: "Dal Makhani", 6: "Gulab Jamun", 7: "Sizzling Brownie" };
                const name = names[itemId] || "Item";
                animateDynamicIsland(\`Added \${name}!\`, "shopping_cart");
            } else if (change < 0 && oldQty > 0 && demoQuantities[itemId] === 0) {
                // If we removed Butter Chicken completely, clear its modifiers as well
                if (itemId === 3) demoModifierCost = 0;
            }

            updateDemoCart();
        };

        function updateDemoCart() {
            let totalQty = 0;
            let totalPrice = 0;
            for (let id in demoQuantities) {
                totalQty += demoQuantities[id];
                totalPrice += (demoQuantities[id] * demoPrices[id]);
            }
            totalPrice += demoModifierCost;

            const badge = document.getElementById('mock-cart-badge');
            const total = document.getElementById('mock-cart-total');

            if (badge) badge.textContent = \`\${totalQty} item\${totalQty === 1 ? '' : 's'} in cart\`;
            if (total) total.textContent = \`₹\${totalPrice.toLocaleString('en-IN')}\`;
        }

        // Web Audio synthesized sound system
        window.playWarmChime = function() {
            try {
                const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
                const osc = audioCtx.createOscillator();
                const gainNode = audioCtx.createGain();
                osc.connect(gainNode);
                gainNode.connect(audioCtx.destination);
                osc.type = 'sine';
                osc.frequency.setValueAtTime(587.33, audioCtx.currentTime); // D5
                osc.frequency.exponentialRampToValueAtTime(880, audioCtx.currentTime + 0.15); // A5
                gainNode.gain.setValueAtTime(0.3, audioCtx.currentTime);
                gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.4);
                osc.start(audioCtx.currentTime);
                osc.stop(audioCtx.currentTime + 0.4);
            } catch (e) {
                console.warn('Audio system blocked or unsupported:', e);
            }
        };

        window.playDoubleChime = function() {
            try {
                const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
                const osc1 = audioCtx.createOscillator();
                const gain1 = audioCtx.createGain();
                osc1.connect(gain1);
                gain1.connect(audioCtx.destination);
                osc1.type = 'sine';
                osc1.frequency.setValueAtTime(880, audioCtx.currentTime); // A5
                gain1.gain.setValueAtTime(0.2, audioCtx.currentTime);
                gain1.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.25);
                osc1.start(audioCtx.currentTime);
                osc1.stop(audioCtx.currentTime + 0.25);

                const osc2 = audioCtx.createOscillator();
                const gain2 = audioCtx.createGain();
                osc2.connect(gain2);
                gain2.connect(audioCtx.destination);
                osc2.type = 'sine';
                osc2.frequency.setValueAtTime(1174.66, audioCtx.currentTime + 0.12); // D6
                gain2.gain.setValueAtTime(0.2, audioCtx.currentTime + 0.12);
                gain2.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.4);
                osc2.start(audioCtx.currentTime + 0.12);
                osc2.stop(audioCtx.currentTime + 0.4);
            } catch (e) {
                console.warn('Audio system blocked or unsupported:', e);
            }
        };

        // Synthesize camera shutter noise using short bandpass random noise
        function playCameraShutter() {
            try {
                const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
                const bufferSize = audioCtx.sampleRate * 0.12;
                const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
                const data = buffer.getChannelData(0);
                for (let i = 0; i < bufferSize; i++) {
                    data[i] = Math.random() * 2 - 1;
                }
                const noise = audioCtx.createBufferSource();
                noise.buffer = buffer;

                const filter = audioCtx.createBiquadFilter();
                filter.type = 'bandpass';
                filter.frequency.value = 1000;

                const gain = audioCtx.createGain();
                gain.gain.setValueAtTime(0.4, audioCtx.currentTime);
                gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.1);

                noise.connect(filter);
                filter.connect(gain);
                gain.connect(audioCtx.destination);

                noise.start();
            } catch (e) {
                console.warn('Shutter sound blocked:', e);
            }
        }

        // Synthesize pan sizzling noise using white noise and dynamic bandpass filter
        window.playSizzleSound = function() {
            try {
                const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
                const bufferSize = audioCtx.sampleRate * 1.5; // 1.5 seconds sizzling
                const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
                const data = buffer.getChannelData(0);
                for (let i = 0; i < bufferSize; i++) {
                    data[i] = Math.random() * 2 - 1;
                }
                const noise = audioCtx.createBufferSource();
                noise.buffer = buffer;

                const filter = audioCtx.createBiquadFilter();
                filter.type = 'bandpass';
                filter.frequency.value = 4000;
                filter.Q.value = 1.5;

                const gain = audioCtx.createGain();
                gain.gain.setValueAtTime(0.0, audioCtx.currentTime);
                gain.gain.linearRampToValueAtTime(0.1, audioCtx.currentTime + 0.15);
                gain.gain.setValueAtTime(0.1, audioCtx.currentTime + 1.2);
                gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 1.5);

                noise.connect(filter);
                filter.connect(gain);
                gain.connect(audioCtx.destination);

                noise.start();
                noise.stop(audioCtx.currentTime + 1.5);
            } catch (e) {
                console.warn('Sizzle sound blocked:', e);
            }
        };

        // Synthesize organic service bell Strike dual tone "Ding!"
        window.playOrderBell = function() {
            try {
                const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
                const now = audioCtx.currentTime;
                
                const osc1 = audioCtx.createOscillator();
                const osc2 = audioCtx.createOscillator();
                const gain = audioCtx.createGain();
                
                osc1.type = 'sine';
                osc1.frequency.setValueAtTime(1480, now); // F#6
                
                osc2.type = 'sine';
                osc2.frequency.setValueAtTime(2220, now); // overtone perfect fifth
                
                gain.gain.setValueAtTime(0.25, now);
                gain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
                
                osc1.connect(gain);
                osc2.connect(gain);
                gain.connect(audioCtx.destination);
                
                osc1.start(now);
                osc2.start(now);
                osc1.stop(now + 1.2);
                osc2.stop(now + 1.2);
            } catch (e) {
                console.warn('Order bell blocked:', e);
            }
        };

        // KDS state and simulation triggers
        window.triggerMockKdsOrder = function() {
            let totalQty = 0;
            for (let id in demoQuantities) {
                totalQty += demoQuantities[id];
            }
            if (totalQty === 0) {
                alert('Add some dishes to your cart first in the mockup screen!');
                return;
            }
            playWarmChime();
            alert('🚀 Order sent to kitchen! Check the KDS Kitchen Display Board below to start preparing!');
            
            // Reset KDS Board state to Pending
            const badge = document.getElementById('kds-status-badge');
            if (badge) {
                badge.className = 'px-3 py-1 rounded-full text-[10px] font-black tracking-wider uppercase bg-primary/10 text-primary border border-primary/20 flex items-center gap-1.5';
                badge.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-primary animate-ping"></span><span>PENDING</span>';
            }
            const btnPrep = document.getElementById('btn-kds-preparing');
            const btnServed = document.getElementById('btn-kds-served');
            if (btnPrep) {
                btnPrep.disabled = false;
                btnPrep.className = 'flex-1 bg-primary text-white border-0 py-3.5 rounded-xl font-bold text-xs hover:bg-primary-container cursor-pointer transition-all active:scale-95 text-center';
            }
            if (btnServed) {
                btnServed.disabled = true;
                btnServed.className = 'flex-1 bg-white text-slate-300 border border-slate-200 py-3.5 rounded-xl font-bold text-xs text-center cursor-not-allowed';
            }

            // Reset cart quantities
            for (let id in demoQuantities) {
                demoQuantities[id] = 0;
                const label = document.getElementById(\`demo-item-\${id}-qty\`);
                if (label) label.textContent = '0';
            }
            demoModifierCost = 0;
            updateDemoCart();
        };

        // KDS Button Chimes hooked with Sizzle and service Ding sound effects
        window.advanceKdsState = function(state) {
            const badge = document.getElementById('kds-status-badge');
            const btnPrep = document.getElementById('btn-kds-preparing');
            const btnServed = document.getElementById('btn-kds-served');

            if (state === 'preparing') {
                // Play chef sizzle pan!
                playSizzleSound();
                if (badge) {
                    badge.className = 'px-3 py-1 rounded-full text-[10px] font-black tracking-wider uppercase bg-blue-500/20 text-blue-400 border border-blue-500/30 flex items-center gap-1.5';
                    badge.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-blue-400 animate-spin"></span><span>PREPARING</span>';
                }
                if (btnPrep) {
                    btnPrep.disabled = true;
                    btnPrep.className = 'flex-1 bg-white/5 text-slate-300 border border-slate-200 py-3.5 rounded-xl font-bold text-xs text-center cursor-not-allowed';
                }
                if (btnServed) {
                    btnServed.disabled = false;
                    btnServed.className = 'flex-1 bg-primary text-white border-0 py-3.5 rounded-xl font-bold text-xs hover:bg-primary-container cursor-pointer transition-all active:scale-95 text-center';
                }
            } else if (state === 'served') {
                // Play service bell Ding!
                playOrderBell();
                if (badge) {
                    badge.className = 'px-3 py-1 rounded-full text-[10px] font-black tracking-wider uppercase bg-green-500/20 text-green-400 border border-green-500/30 flex items-center gap-1.5';
                    badge.innerHTML = '<span>SERVED & READY</span>';
                }
                if (btnServed) {
                    btnServed.disabled = true;
                    btnServed.className = 'flex-1 bg-white/5 text-slate-300 border border-slate-200 py-3.5 rounded-xl font-bold text-xs text-center cursor-not-allowed';
                }
                alert('🔔 Table 4 order marked ready! Server has been dispatched!');
            }
        };

        // Active Category Selector
        window.selectMockCategory = function(cat) {
            const categories = ['starters', 'main', 'desserts'];
            categories.forEach(c => {
                const btn = document.getElementById(\`mock-cat-\${c}\`);
                if (btn) {
                    if (c === cat) {
                        btn.className = 'bg-primary text-white px-3 py-1 rounded-full whitespace-nowrap border-0 font-bold cursor-pointer transition-all';
                    } else {
                        btn.className = 'bg-white text-gray-600 border border-gray-200/60 px-3 py-1 rounded-full whitespace-nowrap font-bold cursor-pointer hover:bg-gray-50 transition-all';
                    }
                }
            });

            const dietBtn = document.querySelector('.diet-active');
            const activeDiet = dietBtn ? dietBtn.id.replace('mock-diet-', '') : 'all';
            updateDishesVisibility(cat, activeDiet);
            playWarmChime();
        };

        // Active Dietary toggles
        window.filterMockDiet = function(diet) {
            const diets = ['all', 'veg', 'nv'];
            diets.forEach(d => {
                const btn = document.getElementById(\`mock-diet-\${d}\`);
                if (btn) {
                    if (d === diet) {
                        btn.className = 'bg-white text-slate-800 py-1 rounded shadow-sm border-0 font-bold transition-all cursor-pointer diet-active';
                    } else {
                        btn.className = 'text-gray-500 hover:text-slate-800 py-1 rounded border-0 font-bold transition-all bg-transparent cursor-pointer flex items-center justify-center gap-1';
                    }
                }
            });

            // Find current category
            let activeCategory = 'starters';
            ['starters', 'main', 'desserts'].forEach(c => {
                const btn = document.getElementById(\`mock-cat-\${c}\`);
                if (btn && btn.classList.contains('bg-primary')) {
                    activeCategory = c;
                }
            });

            updateDishesVisibility(activeCategory, diet);
            playWarmChime();
        };

        function updateDishesVisibility(category, diet) {
            const cards = document.querySelectorAll('#mock-dishes-container .mock-item-card');
            cards.forEach(card => {
                const cardCat = card.getAttribute('data-category');
                const cardDiet = card.getAttribute('data-diet');

                const matchesCat = (cardCat === category);
                const matchesDiet = (diet === 'all' || cardDiet === diet);

                if (matchesCat && matchesDiet) {
                    card.style.display = 'flex';
                    setTimeout(() => {
                        card.style.opacity = '1';
                        card.style.transform = 'scale(1)';
                    }, 50);
                } else {
                    card.style.opacity = '0';
                    card.style.transform = 'scale(0.95)';
                    setTimeout(() => {
                        card.style.display = 'none';
                    }, 180);
                }
            });
        }

        // PDF Magnifying lens tracking
        window.showPdfLens = function(e, title, desc, price) {
            const lens = document.getElementById('pdf-hover-lens');
            const viewport = document.getElementById('pdf-view-viewport');
            if (!lens || !viewport) return;

            const rect = viewport.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;

            // Position offset relative to mouse
            lens.style.left = \`\${x - 40}px\`;
            lens.style.top = \`\${y - 110}px\`;
            lens.style.opacity = '1';
            lens.style.transform = 'scale(1)';

            document.getElementById('lens-title').textContent = title;
            document.getElementById('lens-desc').textContent = desc;
            document.getElementById('lens-price').textContent = price;
        };

        window.hidePdfLens = function() {
            const lens = document.getElementById('pdf-hover-lens');
            if (lens) {
                lens.style.opacity = '0';
                lens.style.transform = 'scale(0.5)';
            }
        };

        // Dynamic Menu Theme Showcaser
        window.setMenuTheme = function(theme) {
            const screen = document.getElementById('mock-menu-screen');
            const cards = document.querySelectorAll('.mock-item-card');
            const headerArea = document.getElementById('mock-menu-header-area');
            const itemTitles = document.querySelectorAll('.mock-item-title');
            const itemPrices = document.querySelectorAll('.mock-item-price');
            const statusBar = document.getElementById('mock-status-bar');

            if (!screen) return;
            
            // Play a soft chime when a theme is switched
            playWarmChime();

            // Toggle dark theme inside status bar clock
            if (theme === 'dark') {
                if (statusBar) statusBar.style.color = '#fff';
            } else {
                if (statusBar) statusBar.style.color = '#1e293b';
            }

            if (theme === 'classic') {
                screen.style.backgroundColor = '#f7f2ea';
                screen.style.color = '#1b1712';
                if (headerArea) {
                    headerArea.innerHTML = '<h5 class="font-serif text-base font-extrabold text-[#a62900] leading-tight">The Golden Fork</h5><p class="text-[8px] text-gray-400 tracking-widest uppercase font-bold">Premium Fine Dining</p>';
                }
                cards.forEach(card => {
                    card.className = 'mock-item-card flex gap-2.5 bg-white p-2.5 rounded-xl border border-gray-100 items-center shadow-sm transition-all duration-300';
                });
                itemTitles.forEach(t => { t.className = 'font-bold text-xs truncate mock-item-title text-[#1b1712]'; });
                itemPrices.forEach(p => { p.className = 'font-bold text-xs text-[#a62900] mock-item-price'; });
            } else if (theme === 'dark') {
                screen.style.backgroundColor = '#07101b';
                screen.style.color = '#e8eff9';
                if (headerArea) {
                    headerArea.innerHTML = '<h5 class="font-sans text-base font-black text-amber-400 leading-tight">The Golden Fork</h5><p class="text-[8px] text-gray-500 tracking-widest uppercase font-bold">Modern Dark Bistro</p>';
                }
                cards.forEach(card => {
                    card.className = 'mock-item-card flex gap-2.5 bg-[#111b28] p-2.5 rounded-xl border border-white/5 items-center shadow-sm transition-all duration-300';
                });
                itemTitles.forEach(t => { t.className = 'font-bold text-xs truncate mock-item-title text-gray-100'; });
                itemPrices.forEach(p => { p.className = 'font-bold text-xs text-amber-400 mock-item-price'; });
            } else if (theme === 'vintage-sage') {
                screen.style.backgroundColor = '#ecf3e9';
                screen.style.color = '#1c3425';
                if (headerArea) {
                    headerArea.innerHTML = '<h5 class="font-serif text-base italic font-bold text-emerald-800 leading-tight">The Golden Fork</h5><p class="text-[8px] text-emerald-600/70 tracking-widest uppercase font-bold">Organic Sage Cafe</p>';
                }
                cards.forEach(card => {
                    card.className = 'mock-item-card flex gap-2.5 bg-white p-2.5 rounded-xl border border-emerald-100 items-center shadow-sm transition-all duration-300';
                });
                itemTitles.forEach(t => { t.className = 'font-bold text-xs truncate mock-item-title text-[#1c3425]'; });
                itemPrices.forEach(p => { p.className = 'font-bold text-xs text-emerald-800 mock-item-price'; });
            } else if (theme === 'sunset-blush') {
                screen.style.backgroundColor = '#fff1f2';
                screen.style.color = '#4c0519';
                if (headerArea) {
                    headerArea.innerHTML = '<h5 class="font-sans text-base font-extrabold text-pink-600 leading-tight">The Golden Fork</h5><p class="text-[8px] text-pink-400 tracking-widest uppercase font-bold">Gourmet Patisserie</p>';
                }
                cards.forEach(card => {
                    card.className = 'mock-item-card flex gap-2.5 bg-white p-2.5 rounded-xl border border-pink-100 items-center shadow-sm transition-all duration-300';
                });
                itemTitles.forEach(t => { t.className = 'font-bold text-xs truncate mock-item-title text-[#4c0519]'; });
                itemPrices.forEach(p => { p.className = 'font-bold text-xs text-pink-600 mock-item-price'; });
            }
        };

        // Interactive PDF zoom logic
        window.setPdfZoom = function(scale) {
            const content = document.getElementById('pdf-zoomable-content');
            const lens = document.getElementById('pdf-zoom-lens');
            if (content) {
                if (scale > 1) {
                    content.style.transform = \`scale(\${scale}) translate(10px, 15px)\`;
                    if (lens) lens.classList.add('hidden'); // hide help indicator when zoomed
                } else {
                    content.style.transform = \`scale(1) translate(0, 0)\`;
                    if (lens) lens.classList.remove('hidden');
                }
                // Play warm confirmation chime
                playWarmChime();
            }
        };

        // Tabletop QR standee dynamic 3D mouse rotation physics
        window.handleStandee3DRotation = function(e) {
            const container = document.getElementById('physical-standee-container');
            if (!container) return;

            const rect = container.getBoundingClientRect();
            const width = rect.width;
            const height = rect.height;

            const mouseX = e.clientX - rect.left - (width / 2);
            const mouseY = e.clientY - rect.top - (height / 2);

            // Cap rotation angle to ±12 degrees for physical realism
            const rotateY = (mouseX / (width / 2)) * 12;
            const rotateX = -(mouseY / (height / 2)) * 12;

            container.style.transform = \`perspective(1000px) rotateY(\${rotateY}deg) rotateX(\${rotateX}deg)\`;
            container.style.transition = 'transform 0.05s ease-out';
        };

        window.resetStandeeRotation = function() {
            const container = document.getElementById('physical-standee-container');
            if (container) {
                container.style.transform = 'perspective(1000px) rotateY(0deg) rotateX(0deg)';
                container.style.transition = 'transform 0.5s ease-out';
            }
        };

        // Trigger QR scan simulated Shutter + Flash overlay
        window.simulateQrScan = function() {
            const flash = document.getElementById('camera-flash');
            if (flash) {
                // Play physical click shutter
                playCameraShutter();
                
                flash.style.opacity = '1';
                setTimeout(() => {
                    flash.style.opacity = '0';
                    setTimeout(() => {
                        playDoubleChime();
                        alert('📸 Premium Standee scanned! Simulated guest device opening live catalog: http://localhost:3001/menu/the-golden-fork');
                    }, 250);
                }, 120);
            }
        };

        // Synthesize pan sizzling noise using white noise and dynamic bandpass filter
        window.playSizzleSound = function() {
            try {
                const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
                const bufferSize = audioCtx.sampleRate * 1.5; // 1.5 seconds sizzling
                const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
                const data = buffer.getChannelData(0);
                for (let i = 0; i < bufferSize; i++) {
                    data[i] = Math.random() * 2 - 1;
                }
                const noise = audioCtx.createBufferSource();
                noise.buffer = buffer;

                const filter = audioCtx.createBiquadFilter();
                filter.type = 'bandpass';
                filter.frequency.value = 4000;
                filter.Q.value = 1.5;

                const gain = audioCtx.createGain();
                gain.gain.setValueAtTime(0.0, audioCtx.currentTime);
                gain.gain.linearRampToValueAtTime(0.1, audioCtx.currentTime + 0.15);
                gain.gain.setValueAtTime(0.1, audioCtx.currentTime + 1.2);
                gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 1.5);

                noise.connect(filter);
                filter.connect(gain);
                gain.connect(audioCtx.destination);

                noise.start();
                noise.stop(audioCtx.currentTime + 1.5);
            } catch (e) {
                console.warn('Sizzle sound blocked:', e);
            }
        };

        // Synthesize organic service bell Strike dual tone "Ding!"
        window.playOrderBell = function() {
            try {
                const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
                const now = audioCtx.currentTime;
                
                const osc1 = audioCtx.createOscillator();
                const osc2 = audioCtx.createOscillator();
                const gain = audioCtx.createGain();
                
                osc1.type = 'sine';
                osc1.frequency.setValueAtTime(1480, now); // F#6
                
                osc2.type = 'sine';
                osc2.frequency.setValueAtTime(2220, now); // overtone perfect fifth
                
                gain.gain.setValueAtTime(0.25, now);
                gain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
                
                osc1.connect(gain);
                osc2.connect(gain);
                gain.connect(audioCtx.destination);
                
                osc1.start(now);
                osc2.start(now);
                osc1.stop(now + 1.2);
                osc2.stop(now + 1.2);
            } catch (e) {
                console.warn('Order bell blocked:', e);
            }
        };

        // CRM Marketing Campaign Blast Simulation with animated flying SMS cohort alerts
        let blastTimer = null;
        window.triggerCrmMarketingBlast = function() {
            const statusBox = document.getElementById('crm-blast-status-box');
            if (statusBox) statusBox.classList.remove('hidden');

            const label = document.getElementById('crm-blast-label');
            const bar = document.getElementById('crm-blast-progress');
            const percent = document.getElementById('crm-blast-percent');
            const flyingContainer = document.getElementById('crm-flying-notifications');

            if (blastTimer) clearInterval(blastTimer);
            let progress = 0;
            label.textContent = 'Filtering customer cohorts...';
            
            if (flyingContainer) flyingContainer.innerHTML = '';

            blastTimer = setInterval(() => {
                progress += 5;
                if (progress > 100) {
                    clearInterval(blastTimer);
                    label.textContent = '✅ Campaign delivered successfully!';
                    playOrderBell();
                    alert('✨ 1-click promotion delivered to 52 repeat diners! SMS and WhatsApp API hooks processed successfully.');
                    return;
                }
                
                if (progress === 30) {
                    label.textContent = 'Formulating message and discount links...';
                    spawnFlyingBubble("💬 Siddharth R. opened SMS! 🥟");
                } else if (progress === 60) {
                    label.textContent = 'Pushing broadcasts to WhatsApp/SMS channels...';
                    spawnFlyingBubble("💬 Priya M. claimed free dessert! 🍰");
                } else if (progress === 90) {
                    label.textContent = 'Awaiting real-time conversion reports...';
                    spawnFlyingBubble("💬 Rahul K. booked a table! 📅");
                }

                bar.style.width = \`\${progress}%\`;
                percent.textContent = \`\${progress}%\`;
            }, 100);
        };

        function spawnFlyingBubble(text) {
            const container = document.getElementById('crm-flying-notifications');
            if (!container) return;

            const bubble = document.createElement('div');
            bubble.className = 'absolute bg-slate-900 border border-amber-400 text-white font-bold text-[9px] px-3.5 py-2 rounded-xl shadow-lg z-50 pointer-events-none transition-all duration-1000 ease-out';
            
            // Random horizontal starting offset
            const randomX = Math.floor(Math.random() * 50) + 25; // 25% to 75%
            bubble.style.left = \`\${randomX}%\`;
            bubble.style.bottom = '10px';
            bubble.style.opacity = '0';
            bubble.style.transform = 'translateY(10px) scale(0.8)';
            
            container.appendChild(bubble);
            bubble.textContent = text;
            
            // Play a soft bubble chime
            playWarmChime();

            // Trigger animation frame
            setTimeout(() => {
                bubble.style.opacity = '1';
                bubble.style.transform = 'translateY(-180px) scale(1.1)';
                
                // Fade away near peak
                setTimeout(() => {
                    bubble.style.opacity = '0';
                    setTimeout(() => {
                        bubble.remove();
                    }, 1000);
                }, 1200);
            }, 50);
        }

        // Flippable 3D Paper-Menu Pages Data
        const paperMenuPages = [
            {
                title: "STARTERS & APPETIZERS",
                pageNum: "PAGE 1 of 3",
                items: [
                    { name: "Paneer Tikka", price: "₹225", desc: "Spiced charcoal-fired paneer chunks with peppers." },
                    { name: "Chicken Seekh Kebab", price: "₹280", desc: "Juicy minced chicken skewered with fresh coriander." },
                    { name: "Hara Bhara Kebab", price: "₹195", desc: "Deep-fried spinach, green peas, and potato patties." }
                ]
            },
            {
                title: "MAIN COURSES",
                pageNum: "PAGE 2 of 3",
                items: [
                    { name: "Butter Chicken", price: "₹380", desc: "Tandoori-roasted boneless chunks slow-cooked in butter rich tomato gravy." },
                    { name: "Paneer Butter Masala", price: "₹320", desc: "Cottage cheese cubes tossed in spicy rich tomato-cashew curry." },
                    { name: "Dal Makhani", price: "₹260", desc: "Slow-cooked black lentils with fresh cream and butter." }
                ]
            },
            {
                title: "DELIGHTFUL DESSERTS",
                pageNum: "PAGE 3 of 3",
                items: [
                    { name: "Gulab Jamun", price: "₹120", desc: "Warm golden milk-solid dumplings soaked in sugar syrup." },
                    { name: "Kesari Kulfi", price: "₹140", desc: "Traditional Indian saffron and cardamom condensed ice-cream." },
                    { name: "Chocolate Lava Cake", price: "₹180", desc: "Warm moist chocolate cake with a rich liquid center fudge." }
                ]
            }
        ];
        let paperMenuIndex = 0;

        window.advance3dMenuPage = function() {
            const pageContainer = document.getElementById('3d-swipe-menu-page');
            if (pageContainer) {
                // Apply flip-turn perspective tilt transition
                pageContainer.style.transform = 'perspective(600px) rotateY(-90deg)';
                pageContainer.style.opacity = '0.3';
                
                playWarmChime();

                setTimeout(() => {
                    paperMenuIndex = (paperMenuIndex + 1) % paperMenuPages.length;
                    const page = paperMenuPages[paperMenuIndex];
                    
                    const titleEl = document.getElementById('3d-paper-page-title');
                    const numEl = document.getElementById('3d-paper-page-num');
                    const itemsEl = document.getElementById('3d-paper-items-list');

                    if (titleEl) titleEl.textContent = page.title;
                    if (numEl) numEl.textContent = page.pageNum;
                    
                    if (itemsEl) {
                        let html = '';
                        page.items.forEach(item => {
                            html += \`
                                <div class="flex justify-between items-baseline border-b border-dotted border-gray-300">
                                    <span class="font-bold">\${item.name}</span>
                                    <span class="font-bold text-primary">\${item.price}</span>
                                </div>
                                <p class="text-[7px] text-gray-500 leading-tight">\${item.desc}</p>
                            \`;
                        });
                        itemsEl.innerHTML = html;
                    }

                    // Rotate back to view
                    pageContainer.style.transform = 'perspective(600px) rotateY(-5deg)';
                    pageContainer.style.opacity = '1';
                }, 300);
            }
        };

        // Custom interactive standee material toggles
        window.setStandeeMaterial = function(material) {
            const base = document.getElementById('physical-stand-base');
            const btnWood = document.getElementById('btn-material-wood');
            const btnGlass = document.getElementById('btn-material-glass');

            if (material === 'wood') {
                if (base) {
                    base.className = 'absolute bottom-4 w-[280px] h-[28px] bg-gradient-to-r from-[#3e2313] via-[#5c341a] to-[#3e2313] rounded-lg border-b-4 border-[#301e13] z-10 shadow-lg shadow-black/35 transition-all duration-500';
                }
                if (btnWood) btnWood.className = 'p-3 bg-primary/10 border border-primary rounded-xl text-xs font-bold text-primary transition-all cursor-pointer';
                if (btnGlass) btnGlass.className = 'p-3 bg-slate-50 border border-transparent rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-100 transition-all cursor-pointer';
            } else if (material === 'glass') {
                if (base) {
                    base.className = 'absolute bottom-4 w-[280px] h-[24px] bg-[#1e293b]/90 rounded-lg border-b-4 border-slate-950 z-10 shadow-lg shadow-black/35 backdrop-blur-md border-t border-white/10 transition-all duration-500';
                }
                if (btnWood) btnWood.className = 'p-3 bg-slate-50 border border-transparent rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-100 transition-all cursor-pointer';
                if (btnGlass) btnGlass.className = 'p-3 bg-primary/10 border border-primary rounded-xl text-xs font-bold text-primary transition-all cursor-pointer';
            }
        };

        window.setStandeeTable = function(number) {
            const badge = document.getElementById('standee-table-badge');
            if (badge) {
                badge.textContent = number.toUpperCase() || 'TABLE';
            }
        };

        // Live ROI margin recovery calculations
        window.calculateLiveRoi = function() {
            const monthlyPrint = parseFloat(document.getElementById('calc-input-print').value);
            const waiters = parseInt(document.getElementById('calc-input-waiters').value);

            // Recalculated labels
            document.getElementById('calc-label-print').textContent = \`₹\${monthlyPrint.toLocaleString('en-IN')}\`;
            document.getElementById('calc-label-waiters').textContent = \`\${waiters} Staff\`;

            // Savings equations (annualized)
            const printSavings = monthlyPrint * 12;
            
            // Assume average waiter salary is ₹15,000/mo. Cutting floor headcount down to 1 runner staff since guests self-order directly.
            const staffSavings = Math.max(0, (waiters - 1) * 15000 * 12);
            
            const totalSavings = printSavings + staffSavings;

            // Update output displays
            document.getElementById('calc-out-print').textContent = \`₹\${printSavings.toLocaleString('en-IN')}/yr\`;
            document.getElementById('calc-out-staff').textContent = \`₹\${staffSavings.toLocaleString('en-IN')}/yr\`;
            document.getElementById('calc-out-total').textContent = \`₹\${totalSavings.toLocaleString('en-IN')}\`;
        };

        // Live interactive search filter inside the mock smartphone catalog
        window.filterMockMenuDishes = function(query) {
            const lowerQuery = query.toLowerCase().trim();
            const cards = document.querySelectorAll('#mock-menu-screen .mock-item-card');
            
            cards.forEach(card => {
                const titleEl = card.querySelector('.mock-item-title');
                if (titleEl) {
                    const titleText = titleEl.textContent.toLowerCase();
                    if (titleText.includes(lowerQuery)) {
                        card.style.display = 'flex';
                        card.style.opacity = '1';
                        card.style.transform = 'scale(1)';
                    } else {
                        card.style.display = 'none';
                        card.style.opacity = '0';
                        card.style.transform = 'scale(0.95)';
                    }
                }
            });
        };

        // Live 3D Angle Perspective Customizer for the flippable booklet
        window.set3dMenuAngle = function(val) {
            const pageContainer = document.getElementById('3d-swipe-menu-page');
            const angleValLabel = document.getElementById('3d-angle-val');
            
            if (pageContainer) {
                // Dynamically update rotation angles based on slider input
                const rotateY = parseFloat(val);
                const rotateX = Math.abs(rotateY) / 3;
                
                pageContainer.style.transform = \`perspective(600px) rotateY(\s{rotateY}deg) rotateX(\s{rotateX}deg)\`;
                pageContainer.style.transition = 'transform 0.1s ease-out';
                
                if (angleValLabel) {
                    angleValLabel.textContent = \`\${rotateY > 0 ? '+' : ''}\${rotateY}°\`;
                }
            }
        };

        // Initialize calculator on page load
        if (document.getElementById('calc-input-print')) {
            calculateLiveRoi();
        }

        const mobileBtn = document.getElementById('mobile-menu-btn');
        const mainNav = document.getElementById('main-nav');
        if (mobileBtn && mainNav) {
            mobileBtn.addEventListener('click', () => {
                mainNav.classList.toggle('hidden');
                mainNav.classList.toggle('flex');
            });
        }
    </script>
</body>
</html>`;

// Reconstruct and save
fs.writeFileSync(filePath, header + cleanScript, 'utf8');
console.log('index.html cleaned and upgraded successfully!');