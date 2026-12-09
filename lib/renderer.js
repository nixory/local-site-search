"use strict";
/*
 * Local Site Search
 * Adds a search input under the "Local sites" header and filters the sites list.
 * Works on the DOM structurally (no dependency on Local's CSS class names).
 */
module.exports = function () {
	const INPUT_ID = 'lss-search-input';
	const WRAP_ID = 'lss-search-wrap';
	let query = '';
	let observer = null;
	let scheduled = false;

	const css = document.createElement('style');
	css.textContent = `
		#${WRAP_ID}{margin:4px 18px 8px;position:relative;flex:none;display:block;background:none!important}
		#${INPUT_ID}{width:100%;box-sizing:border-box;height:36px;padding:0 34px 0 38px;border-radius:6px;
			border:0;background:rgba(0,0,0,.22);color:inherit;font:inherit;font-size:inherit;outline:none;
			box-shadow:inset 0 0 0 1px transparent;transition:box-shadow .15s}
		#${INPUT_ID}::placeholder{color:inherit;opacity:.45}
		#${INPUT_ID}:focus{box-shadow:inset 0 0 0 1px #51bb7b}
		#${WRAP_ID} .lss-icon{position:absolute;left:14px;top:50%;transform:translateY(-50%);width:16px;height:16px;opacity:.5;pointer-events:none}
		#${WRAP_ID} .lss-clear{position:absolute;right:14px;top:50%;transform:translateY(-52%);cursor:pointer;opacity:.5;display:none;font-size:20px;line-height:1}
		#${WRAP_ID} .lss-clear:hover{opacity:.9}
		[data-lss-hidden]{display:none !important}
		.lss-empty{padding:14px 20px;opacity:.6;font-size:14px}
	`;
	document.head.appendChild(css);

	const norm = (s) => (s || '').trim();

	function findTitle() {
		const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
		let n;
		while ((n = w.nextNode())) {
			if (norm(n.nodeValue) !== 'Local sites' || !n.parentElement) continue;
			const el = n.parentElement;
			if (el.closest('nav, [class*="VerticalNav"], [class*="TID_Main_Nav"]')) continue; // nav icon label
			const r = el.getBoundingClientRect();
			if (r.width === 0 || r.height === 0) continue;
			return el;
		}
		return null;
	}

	// climb from the title to the header block whose next sibling is the (tall) list area
	function findHeaderAndList(title) {
		// climb out of flex rows until we reach the full-width header block of the sites panel
		let el = title;
		while (el && el.parentElement && el !== document.body) {
			const p = el.parentElement;
			const cs = getComputedStyle(p);
			const inRow = cs.display.indexOf('flex') !== -1 && cs.flexDirection.indexOf('row') === 0;
			if (!inRow && el.getBoundingClientRect().width > 250) break;
			el = p;
		}
		if (!el || !el.parentElement || el === document.body) return null;
		// the list is the tallest sibling after the header
		let list = null;
		let best = 0;
		for (const s of el.parentElement.children) {
			if (s === el || s.id === WRAP_ID) continue;
			if (!(el.compareDocumentPosition(s) & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
			const h = s.getBoundingClientRect().height;
			if (h > best) { best = h; list = s; }
		}
		return list && best > 100 ? { header: el, list } : null;
	}

	// fallback: the scrollable list container near the title; the search box is stuck to its top
	function findScroller(title) {
		let el = title;
		for (let i = 0; i < 10 && el && el.parentElement; i++) {
			el = el.parentElement;
			const all = el.querySelectorAll('div');
			for (const d of all) {
				if (d.closest('#' + WRAP_ID)) continue;
				const cs = getComputedStyle(d);
				if ((cs.overflowY === 'auto' || cs.overflowY === 'scroll') && d.getBoundingClientRect().height > 150) {
					return { header: null, list: d, sticky: true };
				}
			}
		}
		return null;
	}

	function describe(el) {
		const r = el.getBoundingClientRect();
		const cs = getComputedStyle(el);
		return el.tagName + '.' + String(el.className).slice(0, 40) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height) +
			' ov=' + cs.overflowY + ' disp=' + cs.display + ' fd=' + cs.flexDirection;
	}

	function locate() {
		// already mounted: reuse the same list (it may stop overflowing once filtered)
		const mounted = document.getElementById(WRAP_ID);
		if (mounted && mounted.isConnected && mounted.style.position === 'sticky' && mounted.parentElement) {
			return { header: null, list: mounted.parentElement, sticky: true, panel: mounted.closest('[class*="SitesSidebar"]') };
		}
		const title = findTitle();
		if (!title) { console.warn('[local-site-search] title "Local sites" not found'); return null; }

		// panel = first ancestor of the title that is tall (the whole sites sidebar)
		let panel = title;
		while (panel.parentElement && panel.parentElement !== document.body && panel.getBoundingClientRect().height < 400) {
			panel = panel.parentElement;
		}

		// the list = innermost real scroll container inside the panel
		let best = null;
		let bestArea = Infinity;
		let strict = false;
		const all = panel.querySelectorAll('*');
		for (const d of all) {
			if (d.closest('#' + WRAP_ID)) continue;
			const r = d.getBoundingClientRect();
			if (r.height < 150 || r.width < 200) continue;
			const oy = getComputedStyle(d).overflowY;
			const isStrict = oy === 'auto' || oy === 'scroll' || oy === 'overlay';
			if (!isStrict && d.scrollHeight <= d.clientHeight + 4) continue;
			if (strict && !isStrict) continue;
			const area = r.width * r.height;
			if ((isStrict && !strict) || area < bestArea) { best = d; bestArea = area; strict = strict || isStrict; }
		}
		if (best) return { header: null, list: best, sticky: true, panel };

		const viaSiblings = findHeaderAndList(title);
		if (viaSiblings) return viaSiblings;

		const chain = [];
		for (let e = title, i = 0; e && i < 8; e = e.parentElement, i++) chain.push(describe(e));
		console.warn('[local-site-search] list not found. title chain:', chain, 'panel:', describe(panel), 'descendants:', all.length);
		return null;
	}

	// a data-attribute survives React re-renders (className gets overwritten on hover)
	function setHidden(el, hidden) {
		if (hidden) el.setAttribute('data-lss-hidden', '1');
		else el.removeAttribute('data-lss-hidden');
	}

	// row = highest ancestor whose text equals the leaf's text
	function rowOf(leaf, list) {
		let el = leaf;
		const text = norm(leaf.textContent);
		while (el.parentElement && el.parentElement !== list && norm(el.parentElement.textContent) === text) {
			el = el.parentElement;
		}
		return el;
	}

	function collectRows(list) {
		const rows = new Set();
		const w = document.createTreeWalker(list, NodeFilter.SHOW_TEXT);
		let n;
		while ((n = w.nextNode())) {
			if (!norm(n.nodeValue) || !n.parentElement) continue;
			if (n.parentElement.closest('#' + WRAP_ID) || n.parentElement.closest('.lss-empty')) continue;
			const row = rowOf(n.parentElement, list);
			rows.add(row);
		}
		return [...rows];
	}

	// group headers carry a collapse toggle at the far right (site rows only have a dot at the left)
	function findToggle(row) {
		const rr = row.getBoundingClientRect();
		if (!rr.width) return null;
		for (const t of row.querySelectorAll('button, svg, [role="button"], span, div')) {
			// svg/button icons have children (path, svg), so allow them explicitly
			if (t.children.length && !/^(svg|button)$/i.test(t.tagName)) continue;
			const r = t.getBoundingClientRect();
			if (r.width && r.width < 40 && r.left + r.width / 2 > rr.left + rr.width * 0.85) return t;
		}
		return null;
	}

	function isGroupHeader(row) {
		return !!findToggle(row);
	}

	// SVG elements have no .click(), so dispatch a real bubbling click
	function clickEl(el) {
		el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
	}

	// collapsed groups that we expanded for the search, so we can collapse them again afterwards
	const expandedByUs = new Set();

	function apply(list) {
		const q = query.toLowerCase();
		// unhide everything first so headers can be recognised (hidden ones have no size)
		list.querySelectorAll('[data-lss-hidden]').forEach((e) => e.removeAttribute('data-lss-hidden'));
		const rows = collectRows(list);
		let visible = 0;
		let header = null;
		let groupVisible = 0;
		let groupTotal = 0;
		let pendingExpand = false;
		const groups = []; // { header, total }
		const closeGroup = () => {
			if (!header) return;
			groups.push({ header, total: groupTotal });
			setHidden(header, !!q && groupTotal > 0 && groupVisible === 0);
		};
		rows.forEach((row) => {
			if (isGroupHeader(row)) {
				closeGroup();
				header = row;
				groupVisible = 0;
				groupTotal = 0;
				return;
			}
			groupTotal++;
			const match = !q || norm(row.textContent).toLowerCase().includes(q);
			setHidden(row, !match);
			if (match) { visible++; groupVisible++; }
		});
		closeGroup();

		// a group with no rendered rows is collapsed: expand it while searching, restore afterwards
		groups.forEach(({ header: h, total }) => {
			const key = norm(h.textContent);
			if (q && total === 0 && !expandedByUs.has(key)) {
				const toggle = findToggle(h);
				if (toggle) {
					expandedByUs.add(key);
					pendingExpand = true;
					clickEl(toggle);
				} else {
					console.warn('[local-site-search] collapsed group toggle not found:', h.outerHTML.slice(0, 400));
				}
			} else if (!q && expandedByUs.has(key)) {
				expandedByUs.delete(key);
				if (total > 0) {
					const toggle = findToggle(h);
					if (toggle) clickEl(toggle);
				}
			}
		});

		let empty = list.querySelector('.lss-empty');
		if (q && visible === 0 && !pendingExpand) {
			if (!empty) {
				empty = document.createElement('div');
				empty.className = 'lss-empty';
				empty.textContent = 'No sites found';
				list.appendChild(empty);
			}
		} else if (empty) {
			empty.remove();
		}
	}

	function ensure() {
		scheduled = false;
		const found = locate();
		if (!found) return;
		const { header, list, sticky } = found;
		void sticky;

		if (observer) observer.disconnect();
		try {
			let wrap = document.getElementById(WRAP_ID);
			if (!wrap) {
				wrap = document.createElement('div');
				wrap.id = WRAP_ID;
				const input = document.createElement('input');
				input.id = INPUT_ID;
				input.type = 'text';
				input.placeholder = 'Search sites';
				input.spellcheck = false;
				input.autocomplete = 'off';
				const clear = document.createElement('span');
				clear.className = 'lss-clear';
				clear.textContent = '×';
				const sync = () => {
					query = input.value;
					clear.style.display = query ? 'block' : 'none';
					const cur = locate();
					if (cur) apply(cur.list);
				};
				input.addEventListener('input', sync);
				input.addEventListener('keydown', (e) => {
					e.stopPropagation();
					if (e.key === 'Escape') { input.value = ''; sync(); input.blur(); }
					if (e.key === 'Enter') {
						const cur = locate();
						if (!cur) return;
						const first = collectRows(cur.list).find((r) => !r.hasAttribute('data-lss-hidden') && !isGroupHeader(r));
						if (first) first.click();
					}
				});
				clear.addEventListener('click', () => { input.value = ''; sync(); input.focus(); });
				const icon = document.createElement('span');
				icon.className = 'lss-icon';
				icon.innerHTML = '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="7" cy="7" r="4.75"/><path d="M10.5 10.5L14 14"/></svg>';
				wrap.appendChild(icon);
				wrap.appendChild(input);
				wrap.appendChild(clear);
			}
			if (sticky) {
				if (list.firstChild !== wrap) list.insertBefore(wrap, list.firstChild);
				// match the sidebar background (ignore light colours such as the scrollbar track)
				let bg = '#2e2e2e';
				for (let p = found.panel || list; p; p = p.parentElement) {
					const c = getComputedStyle(p).backgroundColor;
					if (c && c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') { bg = c; break; }
				}
				const m = bg.match(/\d+/g);
				if (m && (+m[0] + +m[1] + +m[2]) / 3 > 120) bg = '#2e2e2e';
				wrap.style.cssText = 'position:sticky;top:0;z-index:5;margin:0 0 4px;padding:6px 0 8px;background:' + bg;
			} else if (wrap.previousElementSibling !== header) {
				header.insertAdjacentElement('afterend', wrap);
			}
			apply(list);
		} finally {
			start();
		}
	}

	function schedule() {
		if (scheduled) return;
		scheduled = true;
		setTimeout(ensure, 120);
	}

	function start() {
		if (!observer) observer = new MutationObserver(schedule);
		observer.observe(document.body, { childList: true, subtree: true, characterData: true });
	}

	document.addEventListener('keydown', (e) => {
		if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
			const input = document.getElementById(INPUT_ID);
			if (input) { e.preventDefault(); input.focus(); input.select(); }
		}
	});

	start();
	schedule();
};
