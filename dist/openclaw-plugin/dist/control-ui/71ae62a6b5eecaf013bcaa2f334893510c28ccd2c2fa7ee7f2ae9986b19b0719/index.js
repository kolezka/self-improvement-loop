//#region ../../node_modules/.bun/svelte@5.57.0/node_modules/svelte/src/internal/shared/utils.js
var e = Array.isArray, t = Array.prototype.indexOf, n = Array.prototype.includes, r = Array.from, i = Object.defineProperty, a = Object.getOwnPropertyDescriptor, o = Object.getOwnPropertyDescriptors, s = Object.prototype, c = Array.prototype, l = Object.getPrototypeOf, u = Object.isExtensible, d = () => {};
function f(e) {
	for (var t = 0; t < e.length; t++) e[t]();
}
function p() {
	var e, t;
	return {
		promise: new Promise((n, r) => {
			e = n, t = r;
		}),
		resolve: e,
		reject: t
	};
}
function m(e, t) {
	if (Array.isArray(e)) return e;
	if (t === void 0 || !(Symbol.iterator in e)) return Array.from(e);
	let n = [];
	for (let r of e) if (n.push(r), n.length === t) break;
	return n;
}
var h = 1024, g = 2048, _ = 4096, v = 8192, y = 16384, b = 32768, x = 1 << 25, S = 65536, C = 1 << 19, w = 1 << 20, T = 1 << 25, E = 65536, ee = 1 << 21, te = 1 << 22, D = 1 << 23, O = Symbol("$state"), ne = Symbol("component"), re = Symbol("legacy props"), ie = Symbol(""), ae = Symbol("attributes"), oe = Symbol("class"), se = Symbol("style"), ce = Symbol("text"), le = Symbol("form reset"), ue = new class extends Error {
	name = "StaleReactionError";
	message = "The reaction that called `getAbortSignal()` was re-run or destroyed";
}(), de = !!globalThis.document?.contentType && /* @__PURE__ */ globalThis.document.contentType.includes("xml"), fe = {}, pe = Symbol("uninitialized"), me = "http://www.w3.org/1999/xhtml", he = "http://www.w3.org/2000/svg", ge = "http://www.w3.org/1998/Math/MathML";
function _e() {
	console.warn("https://svelte.dev/e/derived_inert");
}
function ve(e) {
	console.warn("https://svelte.dev/e/hydration_mismatch");
}
function ye() {
	console.warn("https://svelte.dev/e/select_multiple_invalid_value");
}
function be() {
	console.warn("https://svelte.dev/e/svelte_boundary_reset_noop");
}
//#endregion
//#region ../../node_modules/.bun/svelte@5.57.0/node_modules/svelte/src/internal/client/dom/hydration.js
var k = !1;
function xe(e) {
	k = e;
}
var A;
function Se(e) {
	if (e === null) throw ve(), fe;
	return A = e;
}
function Ce() {
	return Se(/* @__PURE__ */ sn(A));
}
function j(e) {
	if (k) {
		if (/* @__PURE__ */ sn(A) !== null) throw ve(), fe;
		A = e;
	}
}
function we(e = 1) {
	if (k) {
		for (var t = e, n = A; t--;) n = /* @__PURE__ */ sn(n);
		A = n;
	}
}
function Te(e = !0) {
	for (var t = 0, n = A;;) {
		if (n.nodeType === 8) {
			var r = n.data;
			if (r === "]") {
				if (t === 0) return n;
				--t;
			} else (r === "[" || r === "[!" || r[0] === "[" && !isNaN(Number(r.slice(1)))) && (t += 1);
		}
		var i = /* @__PURE__ */ sn(n);
		e && n.remove(), n = i;
	}
}
function Ee(e) {
	if (!e || e.nodeType !== 8) throw ve(), fe;
	return e.data;
}
//#endregion
//#region ../../node_modules/.bun/svelte@5.57.0/node_modules/svelte/src/internal/client/reactivity/equality.js
function De(e) {
	return e === this.v;
}
function Oe(e, t) {
	return e == e ? e !== t || typeof e == "object" && !!e || typeof e == "function" : t == t;
}
function ke(e) {
	return !Oe(e, this.v);
}
function Ae(e) {
	throw Error("https://svelte.dev/e/lifecycle_outside_component");
}
//#endregion
//#region ../../node_modules/.bun/svelte@5.57.0/node_modules/svelte/src/internal/client/errors.js
function je() {
	throw Error("https://svelte.dev/e/async_derived_orphan");
}
function Me(e, t, n) {
	throw Error("https://svelte.dev/e/each_key_duplicate");
}
function Ne(e) {
	throw Error("https://svelte.dev/e/effect_in_teardown");
}
function Pe() {
	throw Error("https://svelte.dev/e/effect_in_unowned_derived");
}
function Fe(e) {
	throw Error("https://svelte.dev/e/effect_orphan");
}
function Ie() {
	throw Error("https://svelte.dev/e/effect_update_depth_exceeded");
}
function Le(e) {
	throw Error("https://svelte.dev/e/props_invalid_value");
}
function Re() {
	throw Error("https://svelte.dev/e/state_descriptors_fixed");
}
function ze() {
	throw Error("https://svelte.dev/e/state_prototype_fixed");
}
function Be() {
	throw Error("https://svelte.dev/e/state_unsafe_mutation");
}
function Ve() {
	throw Error("https://svelte.dev/e/svelte_boundary_reset_onerror");
}
//#endregion
//#region ../../node_modules/.bun/svelte@5.57.0/node_modules/svelte/src/internal/client/context.js
var He = null;
function Ue(e) {
	He = e;
}
function We(e, t = !1, n) {
	He = {
		p: He,
		i: !1,
		c: null,
		e: null,
		s: e,
		x: null,
		r: Gn,
		l: null
	};
}
function Ge(e) {
	var t = He, n = t.e;
	if (n !== null) {
		t.e = null;
		for (var r of n) bn(r);
	}
	return e !== void 0 && (t.x = e), t.i = !0, He = t.p, Ke(e);
}
function Ke(e = {}) {
	return i(e, ne, { value: !0 }), e;
}
function qe() {
	return !0;
}
//#endregion
//#region ../../node_modules/.bun/svelte@5.57.0/node_modules/svelte/src/internal/client/dom/task.js
var Je = [];
function Ye() {
	var e = Je;
	Je = [], f(e);
}
function Xe(e) {
	if (Je.length === 0 && !Dt) {
		var t = Je;
		queueMicrotask(() => {
			t === Je && Ye();
		});
	}
	Je.push(e);
}
function Ze() {
	for (; Je.length > 0;) Ye();
}
//#endregion
//#region ../../node_modules/.bun/svelte@5.57.0/node_modules/svelte/src/internal/client/reactivity/status.js
var Qe = ~(g | _ | h);
function $e(e, t) {
	e.f = e.f & Qe | t;
}
function et(e) {
	e.f & 512 || e.deps === null ? $e(e, h) : $e(e, _);
}
//#endregion
//#region ../../node_modules/.bun/svelte@5.57.0/node_modules/svelte/src/internal/client/reactivity/utils.js
function tt(e) {
	if (e !== null) for (let t of e) t.f & 2 && t.f & 65536 && (t.f ^= E, tt(t.deps));
}
function nt(e, t, n) {
	e.f & 2048 ? t.add(e) : e.f & 4096 && n.add(e), tt(e.deps), $e(e, h);
}
//#endregion
//#region ../../node_modules/.bun/svelte@5.57.0/node_modules/svelte/src/internal/client/reactivity/store.js
var rt = !1;
function it(e) {
	var t = rt;
	try {
		return rt = !1, [e(), rt];
	} finally {
		rt = t;
	}
}
//#endregion
//#region ../../node_modules/.bun/svelte@5.57.0/node_modules/svelte/src/internal/client/dom/elements/misc.js
function at(e) {
	k && /* @__PURE__ */ on(e) !== null && cn(e);
}
var ot = !1;
function st() {
	ot || (ot = !0, document.addEventListener("reset", (e) => {
		Promise.resolve().then(() => {
			if (!e.defaultPrevented) for (let t of e.target.elements) t[le]?.();
		});
	}, { capture: !0 }));
}
//#endregion
//#region ../../node_modules/.bun/svelte@5.57.0/node_modules/svelte/src/internal/client/dom/elements/bindings/shared.js
function ct(e) {
	var t = Hn, n = Gn;
	Wn(null), Kn(null);
	try {
		return e();
	} finally {
		Wn(t), Kn(n);
	}
}
function lt(e, t, n, r = n) {
	e.addEventListener(t, () => ct(n));
	let i = e[le];
	e[le] = i ? () => {
		i(), r(!0);
	} : () => r(!0), st();
}
//#endregion
//#region ../../node_modules/.bun/svelte@5.57.0/node_modules/svelte/src/internal/client/reactivity/async.js
function ut(e, t, n, r) {
	let i = qe() ? mt : _t;
	var a = e.filter((e) => !e.settled), o = t.map(i);
	if (n.length === 0 && a.length === 0) {
		r(o);
		return;
	}
	var s = Gn, c = dt(), l = a.length === 1 ? a[0].promise : a.length > 1 ? Promise.all(a.map((e) => e.promise)) : null;
	function u(e) {
		if (!(s.f & 16384)) {
			c();
			try {
				r([...o, ...e]);
			} catch (e) {
				pn(e, s);
			}
			ft();
		}
	}
	var d = pt();
	if (n.length === 0) {
		l.then(() => u([])).finally(d);
		return;
	}
	function f() {
		Promise.all(n.map((e) => /* @__PURE__ */ gt(e))).then(u).catch((e) => pn(e, s)).finally(d);
	}
	l ? l.then(() => {
		c(), f(), ft();
	}) : f();
}
function dt() {
	var e = Gn, t = Hn, n = He, r = N;
	return function(i = !0) {
		Kn(e), Wn(t), Ue(n), i && !(e.f & 16384) && (r?.activate(), r?.apply());
	};
}
function ft(e = !0) {
	Kn(null), Wn(null), Ue(null), e && N?.deactivate();
}
function pt() {
	var e = Gn, t = e.b, n = N, r = !!t?.is_rendered();
	return t?.update_pending_count(1, n), n.increment(r, e), () => {
		t?.update_pending_count(-1, n), n.decrement(r, e);
	};
}
/*#__NO_SIDE_EFFECTS__*/
function mt(e) {
	var t = 2 | g;
	return Gn !== null && (Gn.f |= C), {
		ctx: He,
		deps: null,
		effects: null,
		equals: De,
		f: t,
		fn: e,
		reactions: null,
		rv: 0,
		v: pe,
		wv: 0,
		parent: Gn,
		ac: null
	};
}
var ht = Symbol("obsolete");
/*#__NO_SIDE_EFFECTS__*/
function gt(e, t, n) {
	let r = Gn;
	r === null && je();
	var i = void 0, a = Wt(pe), o = !Hn, s = /* @__PURE__ */ new Set();
	return Cn(() => {
		var t = Gn, n = p();
		i = n.promise;
		try {
			Promise.resolve(e()).then(n.resolve, (e) => {
				e !== ue && n.reject(e);
			}).finally(ft);
		} catch (e) {
			n.reject(e), ft();
		}
		var c = N;
		if (o) {
			if (t.f & 32768) var l = pt();
			if (r.b?.is_rendered()) c.async_deriveds.get(t)?.reject(ht);
			else for (let e of s.values()) e.reject(ht);
			s.add(n), c.async_deriveds.set(t, n);
		}
		let u = (e, t = void 0) => {
			l?.(), s.delete(n), t !== ht && (c.activate(), t ? (a.f |= D, Kt(a, t)) : (a.f & 8388608 && (a.f ^= D), Kt(a, e)), c.deactivate());
		};
		n.promise.then(u, (e) => u(null, e || "unknown"));
	}), vn(() => {
		for (let e of s) e.reject(ht);
	}), new Promise((e) => {
		function t(n) {
			function r() {
				n === i ? e(a) : t(i);
			}
			n.then(r, r);
		}
		t(i);
	});
}
/*#__NO_SIDE_EFFECTS__*/
function M(e) {
	let t = /* @__PURE__ */ mt(e);
	return Jn(t), t;
}
/*#__NO_SIDE_EFFECTS__*/
function _t(e) {
	let t = /* @__PURE__ */ mt(e);
	return t.equals = ke, t;
}
function vt(e) {
	var t = e.effects;
	if (t !== null) {
		e.effects = null;
		for (var n = 0; n < t.length; n += 1) An(t[n]);
	}
}
function yt(e) {
	var t, n = Gn, r = e.parent;
	if (!Bn && r !== null && e.v !== pe && r.f & 24576) return _e(), e.v;
	Kn(r);
	try {
		e.f &= ~E, vt(e), t = or(e);
	} finally {
		Kn(n);
	}
	return t;
}
function bt(e) {
	var t = yt(e);
	if (!e.equals(t) && (e.wv = rr(), (!N?.is_fork || e.deps === null) && (N === null ? e.v = t : (N.capture(e, t, !0), wt?.capture(e, t, !0)), e.deps === null))) {
		$e(e, h);
		return;
	}
	Bn || (Tt === null ? et(e) : (_n() || N?.is_fork) && Tt.set(e, t));
}
function xt(e) {
	if (e.effects !== null) for (let t of e.effects) (t.teardown || t.ac) && (t.teardown?.(), t.ac !== null && ct(() => {
		t.ac.abort(ue), t.ac = null;
	}), t.fn !== null && (t.teardown = d), lr(t, 0), On(t));
}
function St(e) {
	if (e.effects !== null) for (let t of e.effects) t.teardown && t.fn !== null && ur(t);
}
//#endregion
//#region ../../node_modules/.bun/svelte@5.57.0/node_modules/svelte/src/internal/client/reactivity/batch.js
var Ct = null, N = null, wt = null, Tt = null, Et = null, Dt = !1, Ot = !1, kt = null, At = null, jt = 0, Mt = 1, Nt = class e {
	id = Mt++;
	#e = !1;
	linked = !0;
	#t = null;
	#n = null;
	async_deriveds = /* @__PURE__ */ new Map();
	current = /* @__PURE__ */ new Map();
	previous = /* @__PURE__ */ new Map();
	#r = /* @__PURE__ */ new Set();
	#i = /* @__PURE__ */ new Set();
	#a = 0;
	#o = /* @__PURE__ */ new Map();
	#s = null;
	#c = [];
	#l = [];
	#u = /* @__PURE__ */ new Set();
	#d = /* @__PURE__ */ new Set();
	#f = /* @__PURE__ */ new Map();
	#p = /* @__PURE__ */ new Set();
	is_fork = !1;
	#m = !1;
	constructor() {
		Ct === null ? Ct = this : (Ct.#n = this, this.#t = Ct), Ct = this;
	}
	#h() {
		if (this.is_fork) return !0;
		for (let n of this.#o.keys()) {
			for (var e = n, t = !1; e.parent !== null;) {
				if (this.#f.has(e)) {
					t = !0;
					break;
				}
				e = e.parent;
			}
			if (!t) return !0;
		}
		return !1;
	}
	skip_effect(e) {
		this.#f.has(e) || this.#f.set(e, {
			d: [],
			m: []
		}), this.#p.delete(e);
	}
	unskip_effect(e, t = (e) => this.schedule(e)) {
		var n = this.#f.get(e);
		if (n) {
			this.#f.delete(e);
			for (var r of n.d) $e(r, g), t(r);
			for (r of n.m) $e(r, _), t(r);
		}
		this.#p.add(e);
	}
	#g() {
		this.#e = !0, jt++ > 1e3 && (this.#x(), Ft());
		for (let e of this.#u) this.#d.delete(e), $e(e, g), this.schedule(e);
		for (let e of this.#d) $e(e, _), this.schedule(e);
		let t = this.#c;
		this.#c = [], this.apply();
		var n = kt = [], r = [], i = At = [];
		for (let e of t) try {
			this.#_(e, n, r);
		} catch (t) {
			throw Bt(e), this.#h() || this.discard(), t;
		}
		if (N = null, i.length > 0) {
			var a = e.ensure();
			for (let e of i) a.schedule(e);
		}
		if (kt = null, At = null, this.#h()) {
			this.#b(r), this.#b(n);
			for (let [e, t] of this.#f) zt(e, t);
			i.length > 0 && N.#g();
			return;
		}
		let o = this.#v();
		if (o) {
			this.#b(r), this.#b(n), o.#y(this);
			return;
		}
		this.#u.clear(), this.#d.clear();
		for (let e of this.#r) e(this);
		this.#r.clear(), wt = this, Lt(r), Lt(n), wt = null, this.#s?.resolve();
		var s = N;
		if (this.#a === 0 && (this.#c.length === 0 || s !== null) && this.#x(), this.#c.length > 0) {
			if (s !== null) {
				let e = s;
				e.#c.push(...this.#c.filter((t) => !e.#c.includes(t)));
			} else s = this;
		}
		s !== null && (Ht.clear(), s.#g());
	}
	#_(e, t, n) {
		e.f ^= h;
		for (var r = e.first; r !== null;) {
			var i = r.f, a = !!(i & 96);
			if (!(a && i & 1024 || i & 8192 || this.#f.has(r)) && r.fn !== null) {
				a ? r.f ^= h : i & 4 ? t.push(r) : ir(r) && (i & 16 && this.#d.add(r), ur(r));
				var o = r.first;
				if (o !== null) {
					r = o;
					continue;
				}
			}
			for (; r !== null;) {
				var s = r.next;
				if (s !== null) {
					r = s;
					break;
				}
				r = r.parent;
			}
		}
	}
	#v() {
		for (var e = this.#t; e !== null;) {
			if (!e.is_fork) {
				for (let [t, [, n]] of this.current) if (e.current.has(t) && !n) return e;
			}
			e = e.#t;
		}
		return null;
	}
	#y(e) {
		for (let [t, n] of e.current) !this.previous.has(t) && e.previous.has(t) && this.previous.set(t, e.previous.get(t)), this.current.set(t, n);
		for (let [t, n] of e.async_deriveds) {
			let e = this.async_deriveds.get(t);
			e && n.promise.then(e.resolve).catch(e.reject);
		}
		e.async_deriveds.clear(), this.transfer_effects(e.#u, e.#d);
		let t = (e) => {
			var n = e.reactions;
			if (n !== null && !(e.f & 2 && !(e.f & 6144))) for (let e of n) {
				var r = e.f;
				if (r & 2) t(e);
				else {
					var i = e;
					r & 4194320 && !this.async_deriveds.has(i) && (this.#d.delete(i), $e(i, g), this.schedule(i));
				}
			}
		};
		for (let e of this.current.keys()) t(e);
		this.oncommit(() => e.discard()), e.#x(), N = this, this.#g();
	}
	#b(e) {
		for (var t = 0; t < e.length; t += 1) nt(e[t], this.#u, this.#d);
	}
	capture(e, t, n = !1) {
		e.v !== pe && !this.previous.has(e) && this.previous.set(e, e.v), e.f & 8388608 || (this.current.set(e, [t, n]), Tt?.set(e, t)), this.is_fork || (e.v = t);
	}
	activate() {
		N = this;
	}
	deactivate() {
		N = null, Tt = null;
	}
	flush() {
		try {
			Ot = !0, N = this, this.#g();
		} finally {
			jt = 0, Et = null, kt = null, At = null, Ot = !1, N = null, Tt = null, Ht.clear();
		}
	}
	discard() {
		for (let e of this.#i) e(this);
		this.#i.clear();
		for (let e of this.async_deriveds.values()) e.reject(ht);
		this.#x(), this.#s?.resolve();
	}
	register_created_effect(e) {
		this.#l.push(e);
	}
	increment(e, t) {
		if (this.#a += 1, e) {
			let e = this.#o.get(t) ?? 0;
			this.#o.set(t, e + 1);
		}
	}
	decrement(e, t) {
		if (--this.#a, e) {
			let e = this.#o.get(t) ?? 0;
			e === 1 ? this.#o.delete(t) : this.#o.set(t, e - 1);
		}
		this.#m || (this.#m = !0, Xe(() => {
			this.#m = !1, this.linked && this.flush();
		}));
	}
	transfer_effects(e, t) {
		for (let t of e) this.#u.add(t);
		for (let e of t) this.#d.add(e);
		e.clear(), t.clear();
	}
	oncommit(e) {
		this.#r.add(e);
	}
	ondiscard(e) {
		this.#i.add(e);
	}
	settled() {
		return (this.#s ??= p()).promise;
	}
	static ensure() {
		if (N === null) {
			let t = N = new e();
			!Ot && !Dt && Xe(() => {
				t.#e || t.flush();
			});
		}
		return N;
	}
	apply() {
		Tt = null;
	}
	schedule(e) {
		if (Et = e, e.b?.is_pending && e.f & 16777228 && !(e.f & 32768)) {
			e.b.defer_effect(e);
			return;
		}
		for (var t = e; t.parent !== null;) {
			t = t.parent;
			var n = t.f;
			if (kt !== null && t === Gn && (Hn === null || !(Hn.f & 2))) return;
			if (n & 96) {
				if (!(n & 1024)) return;
				t.f ^= h;
			}
		}
		this.#c.push(t);
	}
	#x() {
		if (this.linked) {
			var e = this.#t, t = this.#n;
			e === null || (e.#n = t), t === null ? Ct = e : t.#t = e, this.linked = !1;
		}
	}
};
function Pt(e) {
	var t = Dt;
	Dt = !0;
	try {
		var n;
		for (e && (N !== null && !N.is_fork && N.flush(), n = e());;) {
			if (Ze(), N === null) return n;
			N.flush();
		}
	} finally {
		Dt = t;
	}
}
function Ft() {
	try {
		Ie();
	} catch (e) {
		pn(e, Et);
	}
}
var It = null;
function Lt(e) {
	var t = e.length;
	if (t !== 0) {
		for (var n = 0; n < t;) {
			var r = e[n++];
			if (!(r.f & 24576) && ir(r) && (It = /* @__PURE__ */ new Set(), ur(r), r.deps === null && r.first === null && r.nodes === null && r.teardown === null && r.ac === null && Mn(r), It?.size > 0)) {
				Ht.clear();
				for (let e of It) {
					if (e.f & 24576) continue;
					let t = [e], n = e.parent;
					for (; n !== null;) It.has(n) && (It.delete(n), t.push(n)), n = n.parent;
					for (let e = t.length - 1; e >= 0; e--) {
						let n = t[e];
						n.f & 24576 || ur(n);
					}
				}
				It.clear();
			}
		}
		It = null;
	}
}
function Rt(e) {
	N.schedule(e);
}
function zt(e, t) {
	if (!(e.f & 32 && e.f & 1024)) {
		e.f & 2048 ? t.d.push(e) : e.f & 4096 && t.m.push(e), $e(e, h);
		for (var n = e.first; n !== null;) zt(n, t), n = n.next;
	}
}
function Bt(e) {
	$e(e, h);
	for (var t = e.first; t !== null;) Bt(t), t = t.next;
}
//#endregion
//#region ../../node_modules/.bun/svelte@5.57.0/node_modules/svelte/src/internal/client/reactivity/sources.js
var Vt = /* @__PURE__ */ new Set(), Ht = /* @__PURE__ */ new Map(), Ut = !1;
function Wt(e, t) {
	return {
		f: 0,
		v: e,
		reactions: null,
		equals: De,
		rv: 0,
		wv: 0
	};
}
/*#__NO_SIDE_EFFECTS__*/
function P(e, t) {
	let n = Wt(e, t);
	return Jn(n), n;
}
/*#__NO_SIDE_EFFECTS__*/
function Gt(e, t = !1, n = !0) {
	let r = Wt(e);
	return t || (r.equals = ke), r;
}
function F(e, t, n = !1) {
	return Hn !== null && (!Un || Hn.f & 131072) && qe() && Hn.f & 4325394 && (qn === null || !qn.has(e)) && Be(), Kt(e, n ? Xt(t) : t, At);
}
function Kt(e, t, n = null) {
	if (!e.equals(t)) {
		Bn ? Ht.set(e, t) : Ht.has(e) || Ht.set(e, e.v);
		var r = Nt.ensure();
		if (r.capture(e, t), e.f & 2) {
			let t = e;
			e.f & 2048 && yt(t), Tt === null && et(t);
		}
		e.wv = rr(), Yt(e, g, n), qe() && Gn !== null && Gn.f & 1024 && !(Gn.f & 96) && (Zn === null ? Qn([e]) : Zn.push(e)), !r.is_fork && Vt.size > 0 && !Ut && qt();
	}
	return t;
}
function qt() {
	Ut = !1;
	for (let e of Vt) {
		e.f & 1024 && $e(e, _);
		let t;
		try {
			t = ir(e);
		} catch {
			t = !0;
		}
		t && ur(e);
	}
	Vt.clear();
}
function Jt(e) {
	F(e, e.v + 1);
}
function Yt(e, t, n) {
	var r = e.reactions;
	if (r !== null) for (var i = qe(), a = r.length, o = 0; o < a; o++) {
		var s = r[o], c = s.f;
		if (i || s !== Gn) {
			var l = (c & g) === 0;
			if (l && $e(s, t), c & 131072) Vt.add(s);
			else if (c & 2) {
				var u = s;
				Tt?.delete(u), c & 65536 || (c & 512 && (Gn === null || !(Gn.f & 2097152)) && (s.f |= E), Yt(u, _, n));
			} else if (l) {
				var d = s;
				c & 16 && It !== null && It.add(d), n === null ? Rt(d) : n.push(d);
			}
		}
	}
}
function Xt(t) {
	if (typeof t != "object" || !t || O in t || ne in t) return t;
	let n = l(t);
	if (n !== s && n !== c) return t;
	var r = /* @__PURE__ */ new Map(), i = e(t), o = /* @__PURE__ */ P(0), u = null, d = tr, f = (e) => {
		if (tr === d) return e();
		var t = Hn, n = tr;
		Wn(null), nr(d);
		var r = e();
		return Wn(t), nr(n), r;
	};
	return i && r.set("length", /* @__PURE__ */ P(t.length, u)), new Proxy(t, {
		defineProperty(e, t, n) {
			(!("value" in n) || n.configurable === !1 || n.enumerable === !1 || n.writable === !1) && Re();
			var i = r.get(t);
			return i === void 0 ? f(() => {
				var e = /* @__PURE__ */ P(n.value, u);
				return r.set(t, e), e;
			}) : F(i, n.value, !0), !0;
		},
		deleteProperty(e, t) {
			var n = r.get(t);
			if (n === void 0) {
				if (t in e) {
					let e = f(() => /* @__PURE__ */ P(pe, u));
					r.set(t, e), Jt(o);
				}
			} else F(n, pe), Jt(o);
			return !0;
		},
		get(e, n, i) {
			if (n === O) return t;
			var o = r.get(n), s = n in e;
			if (o === void 0 && (!s || a(e, n)?.writable) && (o = f(() => /* @__PURE__ */ P(Xt(s ? e[n] : pe), u)), r.set(n, o)), o !== void 0) {
				var c = V(o);
				return c === pe ? void 0 : c;
			}
			return Reflect.get(e, n, i);
		},
		getOwnPropertyDescriptor(e, t) {
			var n = Reflect.getOwnPropertyDescriptor(e, t);
			if (n && "value" in n) {
				var i = r.get(t);
				i && (n.value = V(i));
			} else if (n === void 0) {
				var a = r.get(t), o = a?.v;
				if (a !== void 0 && o !== pe) return {
					enumerable: !0,
					configurable: !0,
					value: o,
					writable: !0
				};
			}
			return n;
		},
		has(e, t) {
			if (t === O) return !0;
			var n = r.get(t), i = n !== void 0 && n.v !== pe || Reflect.has(e, t);
			return (n !== void 0 || Gn !== null && (!i || a(e, t)?.writable)) && (n === void 0 && (n = f(() => /* @__PURE__ */ P(i ? Xt(e[t]) : pe, u)), r.set(t, n)), V(n) === pe) ? !1 : i;
		},
		set(e, t, n, s) {
			var c = r.get(t), l = t in e;
			if (i && t === "length") for (var d = n; d < c.v; d += 1) {
				var p = r.get(d + "");
				p === void 0 ? d in e && (p = f(() => /* @__PURE__ */ P(pe, u)), r.set(d + "", p)) : F(p, pe);
			}
			if (c === void 0) (!l || a(e, t)?.writable) && (c = f(() => /* @__PURE__ */ P(void 0, u)), F(c, Xt(n)), r.set(t, c));
			else {
				l = c.v !== pe;
				var m = f(() => Xt(n));
				F(c, m);
			}
			var h = Reflect.getOwnPropertyDescriptor(e, t);
			if (h?.set && h.set.call(s, n), !l) {
				if (i && typeof t == "string") {
					var g = r.get("length"), _ = Number(t);
					Number.isInteger(_) && _ >= g.v && F(g, _ + 1);
				}
				Jt(o);
			}
			return !0;
		},
		ownKeys(e) {
			V(o);
			var t = Reflect.ownKeys(e).filter((e) => {
				var t = r.get(e);
				return t === void 0 || t.v !== pe;
			});
			for (var [n, i] of r) i.v !== pe && !(n in e) && t.push(n);
			return t;
		},
		setPrototypeOf() {
			ze();
		}
	});
}
function Zt(e) {
	try {
		if (typeof e == "object" && e && O in e) return e[O];
	} catch {}
	return e;
}
function Qt(e, t) {
	return Object.is(Zt(e), Zt(t));
}
var $t, en, tn, nn;
function rn() {
	if ($t === void 0) {
		$t = window, en = /Firefox/.test(navigator.userAgent);
		var e = Element.prototype, t = Node.prototype, n = Text.prototype;
		tn = a(t, "firstChild").get, nn = a(t, "nextSibling").get, u(e) && (e[oe] = void 0, e[ae] = null, e[se] = void 0, e.__e = void 0), u(n) && (n[ce] = void 0);
	}
}
function an(e = "") {
	return document.createTextNode(e);
}
/*@__NO_SIDE_EFFECTS__*/
function on(e) {
	return tn.call(e);
}
/*@__NO_SIDE_EFFECTS__*/
function sn(e) {
	return nn.call(e);
}
function I(e, t) {
	if (!k) return /* @__PURE__ */ on(e);
	var n = /* @__PURE__ */ on(A);
	if (n === null) n = A.appendChild(an());
	else if (t && n.nodeType !== 3) {
		var r = an();
		return n?.before(r), Se(r), r;
	}
	return t && dn(n), Se(n), n;
}
function L(e, t = !1) {
	if (!k) {
		var n = /* @__PURE__ */ on(e);
		return n instanceof Comment && n.data === "" ? /* @__PURE__ */ sn(n) : n;
	}
	if (t) {
		if (A?.nodeType !== 3) {
			var r = an();
			return A?.before(r), Se(r), r;
		}
		dn(A);
	}
	return A;
}
function R(e, t = !1) {
	if (!k) return /* @__PURE__ */ on(e);
	var n = I(e, t);
	return j(e), n;
}
function z(e, t = 1, n = !1) {
	let r = k ? A : e;
	for (var i; t--;) i = r, r = /* @__PURE__ */ sn(r);
	if (!k) return r;
	if (n) {
		if (r?.nodeType !== 3) {
			var a = an();
			return r === null ? i?.after(a) : r.before(a), Se(a), a;
		}
		dn(r);
	}
	return Se(r), r;
}
function cn(e) {
	e.textContent = "";
}
function ln() {
	return !1;
}
function un(e, t, n) {
	return t == null || t === "http://www.w3.org/1999/xhtml" ? n ? document.createElement(e, { is: n }) : document.createElement(e) : n ? document.createElementNS(t, e, { is: n }) : document.createElementNS(t, e);
}
function dn(e) {
	if (e.nodeValue.length < 65536) return;
	let t = e.nextSibling;
	for (; t !== null && t.nodeType === 3;) t.remove(), e.nodeValue += t.nodeValue, t = e.nextSibling;
}
function fn(e) {
	var t = Gn;
	if (t === null) return Hn.f |= D, e;
	if (!(t.f & 32768) && !(t.f & 4)) throw e;
	pn(e, t);
}
function pn(e, t) {
	if (!(t !== null && t.f & 16384)) {
		for (; t !== null;) {
			if (t.f & 128 && !(t.f & 33570816)) {
				if (!(t.f & 32768)) throw e;
				try {
					t.b.error(e);
					return;
				} catch (t) {
					e = t;
				}
			}
			t = t.parent;
		}
		throw e;
	}
}
//#endregion
//#region ../../node_modules/.bun/svelte@5.57.0/node_modules/svelte/src/internal/client/reactivity/effects.js
function mn(e) {
	Gn === null && (Hn === null && Fe(e), Pe()), Bn && Ne(e);
}
function hn(e, t) {
	var n = t.last;
	n === null ? t.last = t.first = e : (n.next = e, e.prev = n, t.last = e);
}
function gn(e, t) {
	var n = Gn;
	n !== null && n.f & 8192 && (e |= v);
	var r = {
		ctx: He,
		deps: null,
		nodes: null,
		f: e | g | 512,
		first: null,
		fn: t,
		last: null,
		next: null,
		parent: n,
		b: n && n.b,
		prev: null,
		teardown: null,
		wv: 0,
		ac: null
	};
	N?.register_created_effect(r);
	var i = r;
	if (e & 4) kt === null ? Nt.ensure().schedule(r) : kt.push(r);
	else if (t !== null) {
		try {
			ur(r);
		} catch (e) {
			throw An(r), e;
		}
		i.deps === null && i.teardown === null && i.nodes === null && i.first === i.last && !(i.f & 524288) && (i = i.first, e & 16 && e & 65536 && i !== null && (i.f |= S));
	}
	if (i !== null && (i.parent = n, n !== null && hn(i, n), Hn !== null && Hn.f & 2 && !(e & 64))) {
		var a = Hn;
		(a.effects ??= []).push(i);
	}
	return r;
}
function _n() {
	return Hn !== null && !Un;
}
function vn(e) {
	let t = gn(8, null);
	return $e(t, h), t.teardown = e, t;
}
function yn(e) {
	mn("$effect");
	var t = Gn.f;
	if (!Hn && t & 32 && He !== null && !He.i) {
		var n = He;
		(n.e ??= []).push(e);
	} else return bn(e);
}
function bn(e) {
	return gn(4 | w, e);
}
function xn(e) {
	Nt.ensure();
	let t = gn(64 | C, e);
	return (e = {}) => new Promise((n) => {
		e.outro ? Nn(t, () => {
			An(t), n(void 0);
		}) : (An(t), n(void 0));
	});
}
function Sn(e) {
	return gn(4, e);
}
function Cn(e) {
	return gn(te | C, e);
}
function wn(e, t = 0) {
	return gn(8 | t, e);
}
function B(e, t = [], n = [], r = []) {
	ut(r, t, n, (t) => {
		gn(8, () => {
			e(...t.map(V));
		});
	});
}
function Tn(e, t = 0) {
	return gn(16 | t, e);
}
function En(e) {
	return gn(32 | C, e);
}
function Dn(e) {
	var t = e.teardown;
	if (t !== null) {
		let n = Bn, r = Hn;
		Vn(!0), Wn(null);
		try {
			t.call(null);
		} catch (t) {
			pn(t, e.parent);
		} finally {
			Vn(n), Wn(r);
		}
	}
}
function On(e, t = !1) {
	var n = e.first;
	for (e.first = e.last = null; n !== null;) {
		let e = n.ac;
		e !== null && ct(() => {
			e.abort(ue);
		});
		var r = n.next;
		n.f & 64 ? n.parent = null : An(n, t), n = r;
	}
}
function kn(e) {
	for (var t = e.first; t !== null;) {
		var n = t.next;
		t.f & 32 || An(t), t = n;
	}
}
function An(e, t = !0) {
	var n = !1;
	(t || e.f & 262144) && e.nodes !== null && e.nodes.end !== null && (jn(e.nodes.start, e.nodes.end), n = !0), e.f |= x, On(e, t && !n), lr(e, 0);
	var r = e.nodes && e.nodes.t;
	if (r !== null) for (let e of r) e.stop();
	Dn(e), e.f ^= x, e.f |= y;
	var i = e.parent;
	i !== null && i.first !== null && Mn(e), e.next = e.prev = e.teardown = e.ctx = e.deps = e.fn = e.nodes = e.ac = e.b = null;
}
function jn(e, t) {
	for (; e !== null;) {
		var n = e === t ? null : /* @__PURE__ */ sn(e);
		e.remove(), e = n;
	}
}
function Mn(e) {
	var t = e.parent, n = e.prev, r = e.next;
	n !== null && (n.next = r), r !== null && (r.prev = n), t !== null && (t.first === e && (t.first = r), t.last === e && (t.last = n));
}
function Nn(e, t, n = !0) {
	var r = [];
	e.f |= 256, Pn(e, r, !0);
	var i = () => {
		n && An(e), t && t();
	}, a = r.length;
	if (a > 0) {
		var o = () => --a || i();
		for (var s of r) s.out(o);
	} else i();
}
function Pn(e, t, n) {
	if (!(e.f & 8192)) {
		e.f ^= v;
		var r = e.nodes && e.nodes.t;
		if (r !== null) for (let e of r) (e.is_global || n) && t.push(e);
		for (var i = e.first; i !== null;) {
			var a = i.next;
			if (!(i.f & 64)) {
				var o = !!(i.f & 65536) || !!(i.f & 32) && !!(e.f & 16);
				Pn(i, t, o ? n : !1);
			}
			i = a;
		}
	}
}
function Fn(e) {
	e.f &= -257, In(e, !0);
}
function In(e, t) {
	if (!(e.f & 256) && e.f & 8192) {
		e.f ^= v, e.f & 1024 || ($e(e, g), Nt.ensure().schedule(e));
		for (var n = e.first; n !== null;) {
			var r = n.next, i = !!(n.f & 65536) || !!(n.f & 32);
			In(n, i ? t : !1), n = r;
		}
		var a = e.nodes && e.nodes.t;
		if (a !== null) for (let e of a) (e.is_global || t) && e.in();
	}
}
function Ln(e, t) {
	if (e.nodes) for (var n = e.nodes.start, r = e.nodes.end; n !== null;) {
		var i = n === r ? null : /* @__PURE__ */ sn(n);
		t.append(n), n = i;
	}
}
//#endregion
//#region ../../node_modules/.bun/svelte@5.57.0/node_modules/svelte/src/internal/client/legacy.js
var Rn = null, zn = !1, Bn = !1;
function Vn(e) {
	Bn = e;
}
var Hn = null, Un = !1;
function Wn(e) {
	Hn = e;
}
var Gn = null;
function Kn(e) {
	Gn = e;
}
var qn = null;
function Jn(e) {
	Hn !== null && (qn ??= /* @__PURE__ */ new Set()).add(e);
}
var Yn = null, Xn = 0, Zn = null;
function Qn(e) {
	Zn = e;
}
var $n = 1, er = 0, tr = er;
function nr(e) {
	tr = e;
}
function rr() {
	return ++$n;
}
function ir(e) {
	var t = e.f;
	if (t & 2048) return !0;
	if (t & 2 && (e.f &= ~E), t & 4096) {
		for (var n = e.deps, r = n.length, i = 0; i < r; i++) {
			var a = n[i];
			if (ir(a) && bt(a), a.wv > e.wv) return !0;
		}
		t & 512 && Tt === null && $e(e, h);
	}
	return !1;
}
function ar(e, t, n = !0) {
	var r = e.reactions;
	if (r !== null && !(qn !== null && qn.has(e))) for (var i = 0; i < r.length; i++) {
		var a = r[i];
		a.f & 2 ? ar(a, t, !1) : t === a && (n ? $e(a, g) : a.f & 1024 && $e(a, _), Rt(a));
	}
}
function or(e) {
	var t = Yn, n = Xn, r = Zn, i = Hn, a = qn, o = He, s = Un, c = tr, l = e.f;
	Yn = null, Xn = 0, Zn = null, Hn = l & 96 ? null : e, qn = null, Ue(e.ctx), Un = !1, tr = ++er, e.ac !== null && (ct(() => {
		e.ac.abort(ue);
	}), e.ac = null);
	try {
		e.f |= ee;
		var u = e.fn, d = u();
		e.f |= b;
		var f = sr(e);
		if (qe() && Zn !== null && !Un && f !== null && !(e.f & 6146)) for (var p = 0; p < Zn.length; p++) ar(Zn[p], e);
		if (i !== null && i !== e) {
			if (er++, i.deps !== null) for (let e = 0; e < n; e += 1) i.deps[e].rv = er;
			if (t !== null) for (let e of t) e.rv = er;
			Zn !== null && (r === null ? r = Zn : r.push(...Zn));
		}
		return e.f & 8388608 && (e.f ^= D), d;
	} catch (t) {
		return sr(e), fn(t);
	} finally {
		e.f ^= ee, Yn = t, Xn = n, Zn = r, Hn = i, qn = a, Ue(o), Un = s, tr = c;
	}
}
function sr(e) {
	var t = e.deps, n = N?.is_fork;
	if (Yn !== null) {
		var r;
		if (n || lr(e, Xn), t !== null && Xn > 0) for (t.length = Xn + Yn.length, r = 0; r < Yn.length; r++) t[Xn + r] = Yn[r];
		else e.deps = t = Yn;
		if (_n() && e.f & 512) for (r = Xn; r < t.length; r++) (t[r].reactions ??= []).push(e);
	} else !n && t !== null && Xn < t.length && (lr(e, Xn), t.length = Xn);
	return t;
}
function cr(e, r) {
	let i = r.reactions;
	if (i !== null) {
		var a = t.call(i, e);
		if (a !== -1) {
			var o = i.length - 1;
			o === 0 ? i = r.reactions = null : (i[a] = i[o], i.pop());
		}
	}
	if (i === null && r.f & 2 && (Yn === null || !n.call(Yn, r))) {
		var s = r;
		s.f & 512 && (s.f ^= 512, s.f &= ~E), s.v !== pe && et(s), s.ac !== null && ct(() => {
			s.ac.abort(ue), s.ac = null, $e(s, g);
		}), xt(s), lr(s, 0);
	}
}
function lr(e, t) {
	var n = e.deps;
	if (n !== null) for (var r = t; r < n.length; r++) cr(e, n[r]);
}
function ur(e) {
	var t = e.f;
	if (!(t & 16384)) {
		$e(e, h);
		var n = Gn, r = zn;
		Gn = e, zn = !(t & 96);
		try {
			t & 16777232 ? kn(e) : On(e), Dn(e);
			var i = or(e);
			e.teardown = typeof i == "function" ? i : null, e.wv = $n;
		} finally {
			zn = r, Gn = n;
		}
	}
}
async function dr() {
	await Promise.resolve(), Pt();
}
function V(e) {
	var t = !!(e.f & 2);
	if (Rn?.add(e), Hn !== null && !Un && !(Gn !== null && Gn.f & 16384) && (qn === null || !qn.has(e))) {
		var r = Hn.deps;
		if (Hn.f & 2097152) e.rv < er && (e.rv = er, Yn === null && r !== null && r[Xn] === e ? Xn++ : Yn === null ? Yn = [e] : Yn.push(e));
		else {
			Hn.deps ??= [], n.call(Hn.deps, e) || Hn.deps.push(e);
			var i = e.reactions;
			i === null ? e.reactions = [Hn] : n.call(i, Hn) || i.push(Hn);
		}
	}
	if (Bn && Ht.has(e)) return Ht.get(e);
	if (t) {
		var a = e;
		if (Bn) {
			var o = a.v;
			return (!(a.f & 1024) && a.reactions !== null || pr(a)) && (o = yt(a)), Ht.set(a, o), o;
		}
		var s = !(a.f & 512) && !Un && Hn !== null && (zn || !!(Hn.f & 512)), c = (a.f & b) === 0;
		ir(a) && (s && (a.f |= 512), bt(a)), s && !c && (St(a), fr(a));
	}
	if (Tt?.has(e)) return Tt.get(e);
	if (e.f & 8388608) throw e.v;
	return e.v;
}
function fr(e) {
	if (e.f |= 512, e.deps !== null) for (let t of e.deps) (t.reactions ??= []).push(e), t.f & 2 && !(t.f & 512) && (St(t), fr(t));
}
function pr(e) {
	if (e.v === pe) return !0;
	if (e.deps === null) return !1;
	for (let t of e.deps) if (Ht.has(t) || t.f & 2 && pr(t)) return !0;
	return !1;
}
function mr(e) {
	var t = Un;
	try {
		return Un = !0, e();
	} finally {
		Un = t;
	}
}
function hr(e) {
	if (!(typeof e != "object" || !e || e instanceof EventTarget)) {
		if (O in e) gr(e);
		else if (!Array.isArray(e)) for (let t in e) {
			let n = e[t];
			typeof n == "object" && n && O in n && gr(n);
		}
	}
}
function gr(e, t = /* @__PURE__ */ new Set()) {
	if (typeof e == "object" && e && !(e instanceof EventTarget) && !t.has(e)) {
		t.add(e), e instanceof Date && e.getTime();
		for (let n in e) try {
			gr(e[n], t);
		} catch {}
		let n = l(e);
		if (n !== Object.prototype && n !== Array.prototype && n !== Map.prototype && n !== Set.prototype && n !== Date.prototype) {
			let t = o(n);
			for (let n in t) {
				let r = t[n].get;
				if (r) try {
					r.call(e);
				} catch {}
			}
		}
	}
}
[.../* @__PURE__ */ "allowfullscreen.async.autofocus.autoplay.checked.controls.default.disabled.formnovalidate.indeterminate.inert.ismap.loop.multiple.muted.nomodule.novalidate.open.playsinline.readonly.required.reversed.seamless.selected.webkitdirectory.defer.disablepictureinpicture.disableremoteplayback".split(".")];
var _r = ["touchstart", "touchmove"];
function vr(e) {
	return _r.includes(e);
}
//#endregion
//#region ../../node_modules/.bun/svelte@5.57.0/node_modules/svelte/src/internal/client/dev/css.js
var yr = Symbol("events"), br = /* @__PURE__ */ new Set(), xr = /* @__PURE__ */ new Set();
function Sr(e, t, n, r = {}) {
	function i(e) {
		if (r.capture || Dr.call(t, e), !e.cancelBubble) return ct(() => n?.call(this, e));
	}
	return e.startsWith("pointer") || e.startsWith("touch") || e === "wheel" ? Xe(() => {
		t.addEventListener(e, i, r);
	}) : t.addEventListener(e, i, r), i;
}
function Cr(e, t, n, r, i) {
	var a = {
		capture: r,
		passive: i
	}, o = Sr(e, t, n, a);
	(t === document.body || t === window || t === document || t instanceof HTMLMediaElement) && vn(() => {
		t.removeEventListener(e, o, a);
	});
}
function H(e, t, n) {
	(t[yr] ??= {})[e] = n;
}
function wr(e) {
	for (var t = 0; t < e.length; t++) br.add(e[t]);
	for (var n of xr) n(e);
}
var Tr = null, Er = !1;
function Dr(e) {
	var t = this, n = t.ownerDocument, r = e.type, a = e.composedPath?.() || [], o = a[0] || e.target;
	Tr = e, Er || (Er = !0, setTimeout(() => {
		Er = !1, Tr = null;
	}));
	var s = 0, c = Tr === e && e[yr];
	if (c) {
		var l = a.indexOf(c);
		if (l !== -1 && (t === document || t === window)) {
			e[yr] = t;
			return;
		}
		var u = a.indexOf(t);
		if (u === -1) return;
		l <= u && (s = l);
	}
	if (o = a[s] || e.target, o !== t) {
		i(e, "currentTarget", {
			configurable: !0,
			get() {
				return o || n;
			}
		});
		var d = Hn, f = Gn;
		Wn(null), Kn(null);
		try {
			for (var p, m = []; o !== null && o !== t;) {
				try {
					var h = o[yr]?.[r];
					h != null && (!o.disabled || e.target === o) && h.call(o, e);
				} catch (e) {
					p ? m.push(e) : p = e;
				}
				if (e.cancelBubble) break;
				s++, o = s < a.length ? a[s] : null;
			}
			if (p) {
				for (let e of m) queueMicrotask(() => {
					throw e;
				});
				throw p;
			}
		} finally {
			e[yr] = t, delete e.currentTarget, Wn(d), Kn(f);
		}
	}
}
//#endregion
//#region ../../node_modules/.bun/svelte@5.57.0/node_modules/svelte/src/internal/client/dom/reconciler.js
var Or = globalThis?.window?.trustedTypes && /* @__PURE__ */ globalThis.window.trustedTypes.createPolicy("svelte-trusted-html", { createHTML: (e) => e });
function kr(e) {
	return Or?.createHTML(e) ?? e;
}
function Ar(e) {
	var t = un("template");
	return t.innerHTML = kr(e.replaceAll("<!>", "<!---->")), t.content;
}
//#endregion
//#region ../../node_modules/.bun/svelte@5.57.0/node_modules/svelte/src/internal/client/dom/template.js
function jr(e, t) {
	var n = Gn;
	n.nodes === null && (n.nodes = {
		start: e,
		end: t,
		a: null,
		t: null
	});
}
/*#__NO_SIDE_EFFECTS__*/
function U(e, t) {
	var n = !!(t & 1), r = !!(t & 2), i, a = !e.startsWith("<!>");
	return () => {
		if (k) return jr(A, null), A;
		i === void 0 && (i = Ar(a ? e : "<!>" + e), n || (i = /* @__PURE__ */ on(i)));
		var t = r || en ? document.importNode(i, !0) : i.cloneNode(!0);
		if (n) {
			var o = /* @__PURE__ */ on(t), s = t.lastChild;
			jr(o, s);
		} else jr(t, t);
		return t;
	};
}
/*#__NO_SIDE_EFFECTS__*/
function Mr(e, t, n = "svg") {
	var r = !e.startsWith("<!>"), i = !!(t & 1), a = `<${n}>${r ? e : "<!>" + e}</${n}>`, o;
	return () => {
		if (k) return jr(A, null), A;
		if (!o) {
			var e = /* @__PURE__ */ on(Ar(a));
			if (i) for (o = document.createDocumentFragment(); /* @__PURE__ */ on(e);) o.appendChild(/* @__PURE__ */ on(e));
			else o = /* @__PURE__ */ on(e);
		}
		var t = o.cloneNode(!0);
		if (i) {
			var n = /* @__PURE__ */ on(t), r = t.lastChild;
			jr(n, r);
		} else jr(t, t);
		return t;
	};
}
/*#__NO_SIDE_EFFECTS__*/
function Nr(e, t) {
	return /* @__PURE__ */ Mr(e, t, "svg");
}
function Pr(e = "") {
	if (!k) {
		var t = an(e + "");
		return jr(t, t), t;
	}
	var n = A;
	return n.nodeType === 3 ? dn(n) : (n.before(n = an()), Se(n)), jr(n, n), n;
}
function Fr() {
	if (k) return jr(A, null), A;
	var e = document.createDocumentFragment(), t = document.createComment(""), n = an();
	return e.append(t, n), jr(t, n), e;
}
function W(e, t) {
	if (k) {
		var n = Gn;
		(!(n.f & 32768) || n.nodes.end === null) && (n.nodes.end = A), Ce();
		return;
	}
	e !== null && e.before(t);
}
function Ir() {
	if (k && A && A.nodeType === 8 && A.textContent?.startsWith("$")) {
		let e = A.textContent.substring(1);
		return Ce(), e;
	}
	return (window.__svelte ??= {}).uid ??= 1, `c${window.__svelte.uid++}`;
}
//#endregion
//#region ../../node_modules/.bun/svelte@5.57.0/node_modules/svelte/src/reactivity/create-subscriber.js
function Lr(e) {
	let t = 0, n = Wt(0), r;
	return () => {
		_n() && (V(n), wn(() => (t === 0 && (r = mr(() => e(() => Jt(n)))), t += 1, () => {
			Xe(() => {
				--t, t === 0 && (r?.(), r = void 0, Jt(n));
			});
		})));
	};
}
//#endregion
//#region ../../node_modules/.bun/svelte@5.57.0/node_modules/svelte/src/internal/client/dom/blocks/boundary.js
var Rr = S | C;
function zr(e, t, n, r) {
	new Br(e, t, n, r);
}
var Br = class {
	parent;
	is_pending = !1;
	transform_error;
	#e;
	#t = k ? A : null;
	#n;
	#r;
	#i;
	#a = null;
	#o = null;
	#s = null;
	#c = null;
	#l = 0;
	#u = 0;
	#d = !1;
	#f = /* @__PURE__ */ new Set();
	#p = /* @__PURE__ */ new Set();
	#m = null;
	#h = Lr(() => (this.#m = Wt(this.#l), () => {
		this.#m = null;
	}));
	constructor(e, t, n, r) {
		this.#e = e, this.#n = t, this.#r = (e) => {
			var t = Gn;
			t.b = this, t.f |= 128, n(e);
		}, this.parent = Gn.b, this.transform_error = r ?? this.parent?.transform_error ?? ((e) => e), this.#i = Tn(() => {
			if (k) {
				let e = this.#t;
				Ce();
				let t = e.data === "[!";
				if (e.data.startsWith("[?")) {
					let t = JSON.parse(e.data.slice(2));
					this.#_(t);
				} else t ? this.#y() : this.#g();
			} else this.#b();
		}, Rr), k && (this.#e = A);
	}
	#g() {
		try {
			this.#a = En(() => this.#r(this.#e));
		} catch (e) {
			this.error(e);
		}
	}
	#_(e) {
		let t = this.#n.failed, { reset: n, invoke_onerror: r } = this.#v(e);
		Xe(r), t && (this.#s = En(() => {
			t(this.#e, () => e, () => n);
		}));
	}
	#v(e) {
		var t = !1, n = !1;
		let r = () => {
			if (t) {
				be();
				return;
			}
			t = !0, n && Ve(), this.#s !== null && Nn(this.#s, () => {
				this.#s = null;
			}), this.#S(() => {
				this.#b();
			});
		};
		return {
			reset: r,
			invoke_onerror: () => {
				try {
					n = !0, this.#n.onerror?.(e, r), n = !1;
				} catch (e) {
					pn(e, this.#i && this.#i.parent);
				}
			}
		};
	}
	#y() {
		let e = this.#n.pending;
		e && (this.is_pending = !0, this.#o = En(() => e(this.#e)), Xe(() => {
			var e = this.#c = document.createDocumentFragment(), t = an(), n = !1;
			if (e.append(t), this.#a = this.#S(() => {
				try {
					return En(() => this.#r(t));
				} catch (e) {
					try {
						this.error(e), n = !0;
					} catch (e) {
						pn(e, this.#i.parent);
					}
					return null;
				}
			}), this.#a === null) {
				this.#c = null, n && this.#x(N);
				return;
			}
			this.#u === 0 && (this.#e.before(e), this.#c = null, Nn(this.#o, () => {
				this.#o = null;
			}), this.#x(N));
		}));
	}
	#b() {
		try {
			if (this.is_pending = this.has_pending_snippet(), this.#u = 0, this.#l = 0, this.#a = En(() => {
				this.#r(this.#e);
			}), this.#u > 0) {
				var e = this.#c = document.createDocumentFragment();
				Ln(this.#a, e);
				let t = this.#n.pending;
				this.#o = En(() => t(this.#e));
			} else this.#x(N);
		} catch (e) {
			this.error(e);
		}
	}
	#x(e) {
		this.is_pending = !1, e.transfer_effects(this.#f, this.#p);
	}
	defer_effect(e) {
		nt(e, this.#f, this.#p);
	}
	is_rendered() {
		return !this.is_pending && (!this.parent || this.parent.is_rendered());
	}
	has_pending_snippet() {
		return !!this.#n.pending;
	}
	#S(e) {
		var t = Gn, n = Hn, r = He;
		Kn(this.#i), Wn(this.#i), Ue(this.#i.ctx);
		try {
			return Nt.ensure(), e();
		} finally {
			Kn(t), Wn(n), Ue(r);
		}
	}
	#C(e, t) {
		if (!this.has_pending_snippet()) {
			this.parent && this.parent.#C(e, t);
			return;
		}
		this.#u += e, this.#u === 0 && (this.#x(t), this.#o && Nn(this.#o, () => {
			this.#o = null;
		}), this.#c &&= (this.#e.before(this.#c), null));
	}
	update_pending_count(e, t) {
		this.#C(e, t), this.#l += e, !(!this.#m || this.#d) && (this.#d = !0, Xe(() => {
			this.#d = !1, this.#m && Kt(this.#m, this.#l);
		}));
	}
	get_effect_pending() {
		return this.#h(), V(this.#m);
	}
	error(e) {
		if (!this.#n.onerror && !this.#n.failed) throw e;
		N?.is_fork ? (this.#a && N.skip_effect(this.#a), this.#o && N.skip_effect(this.#o), this.#s && N.skip_effect(this.#s), N.oncommit(() => {
			this.#w(e);
		})) : this.#w(e);
	}
	#w(e) {
		this.#a &&= (An(this.#a), null), this.#o &&= (An(this.#o), null), this.#s &&= (An(this.#s), null), k && (Se(this.#t), we(), Se(Te()));
		let t = this.#n.failed, n = (e) => {
			let { reset: n, invoke_onerror: r } = this.#v(e);
			r(), t && (this.#s = this.#S(() => {
				try {
					return En(() => {
						var r = Gn;
						r.b = this, r.f |= 128, t(this.#e, () => e, () => n);
					});
				} catch (e) {
					return pn(e, this.#i.parent), null;
				}
			}));
		};
		Xe(() => {
			var t;
			try {
				t = this.transform_error(e);
			} catch (e) {
				pn(e, this.#i && this.#i.parent);
				return;
			}
			typeof t == "object" && t && typeof t.then == "function" ? t.then(n, (e) => pn(e, this.#i && this.#i.parent)) : n(t);
		});
	}
};
function G(e, t) {
	var n = t == null ? "" : typeof t == "object" ? `${t}` : t;
	n !== (e[ce] ??= e.nodeValue) && (e[ce] = n, e.nodeValue = `${n}`);
}
function Vr(e, t) {
	return Ur(e, t);
}
var Hr = /* @__PURE__ */ new Map();
function Ur(e, { target: t, anchor: n, props: i = {}, events: a, context: o, intro: s = !0, transformError: c }) {
	rn();
	var l = void 0, u = xn(() => {
		var s = n ?? t.appendChild(an());
		zr(s, { pending: () => {} }, (t) => {
			We({});
			var n = He;
			if (o && (n.c = o), a && (i.$$events = a), k && jr(t, null), l = e(t, i) || Ke(), k && (Gn.nodes.end = A, A === null || A.nodeType !== 8 || A.data !== "]")) throw ve(), fe;
			Ge();
		}, c);
		var u = /* @__PURE__ */ new Set(), d = (e) => {
			for (var n = 0; n < e.length; n++) {
				var r = e[n];
				if (!u.has(r)) {
					u.add(r);
					var i = vr(r);
					for (let e of [t, document]) {
						var a = Hr.get(e);
						a === void 0 && (a = /* @__PURE__ */ new Map(), Hr.set(e, a));
						var o = a.get(r);
						o === void 0 ? (e.addEventListener(r, Dr, { passive: i }), a.set(r, 1)) : a.set(r, o + 1);
					}
				}
			}
		};
		return d(r(br)), xr.add(d), () => {
			for (var e of u) for (let n of [t, document]) {
				var r = Hr.get(n), i = r.get(e);
				--i == 0 ? (n.removeEventListener(e, Dr), r.delete(e), r.size === 0 && Hr.delete(n)) : r.set(e, i);
			}
			xr.delete(d), s !== n && s.parentNode?.removeChild(s);
		};
	});
	return Wr.set(l, u), l;
}
var Wr = /* @__PURE__ */ new WeakMap();
function Gr(e, t) {
	let n = Wr.get(e);
	return n ? (Wr.delete(e), n(t)) : Promise.resolve();
}
//#endregion
//#region ../../node_modules/.bun/svelte@5.57.0/node_modules/svelte/src/internal/client/dom/blocks/branches.js
var Kr = class {
	anchor;
	#e = /* @__PURE__ */ new Map();
	#t = /* @__PURE__ */ new Map();
	#n = /* @__PURE__ */ new Map();
	#r = /* @__PURE__ */ new Set();
	#i = !0;
	constructor(e, t = !0) {
		this.anchor = e, this.#i = t;
	}
	#a = (e) => {
		if (this.#e.has(e)) {
			var t = this.#e.get(e), n = this.#t.get(t);
			if (n) Fn(n), this.#r.delete(t);
			else {
				var r = this.#n.get(t);
				r && (Fn(r.effect), this.#t.set(t, r.effect), this.#n.delete(t), r.fragment.lastChild.remove(), this.anchor.before(r.fragment), n = r.effect);
			}
			for (let [t, n] of this.#e) {
				if (this.#e.delete(t), t === e) break;
				let r = this.#n.get(n);
				r && (An(r.effect), this.#n.delete(n));
			}
			for (let [e, r] of this.#t) {
				if (e === t || this.#r.has(e)) continue;
				let i = () => {
					if (Array.from(this.#e.values()).includes(e)) {
						var t = document.createDocumentFragment();
						Ln(r, t), t.append(an()), this.#n.set(e, {
							effect: r,
							fragment: t
						});
					} else An(r);
					this.#r.delete(e), this.#t.delete(e);
				};
				this.#i || !n ? (this.#r.add(e), Nn(r, i, !1)) : i();
			}
		}
	};
	#o = (e) => {
		this.#e.delete(e);
		let t = Array.from(this.#e.values());
		for (let [e, n] of this.#n) t.includes(e) || (An(n.effect), this.#n.delete(e));
	};
	ensure(e, t) {
		var n = N, r = ln();
		if (t && !this.#t.has(e) && !this.#n.has(e)) {
			if (r) {
				var i = document.createDocumentFragment(), a = an();
				i.append(a), this.#n.set(e, {
					effect: En(() => t(a)),
					fragment: i
				});
			} else this.#t.set(e, En(() => t(this.anchor)));
		}
		if (this.#e.set(n, e), r) {
			for (let [t, r] of this.#t) t === e ? n.unskip_effect(r) : n.skip_effect(r);
			for (let [t, r] of this.#n) t === e ? n.unskip_effect(r.effect) : n.skip_effect(r.effect);
			n.oncommit(this.#a), n.ondiscard(this.#o);
		} else k && (this.anchor = A), this.#a(n);
	}
};
//#endregion
//#region ../../node_modules/.bun/svelte@5.57.0/node_modules/svelte/src/internal/client/dom/blocks/if.js
function K(e, t, n = !1) {
	var r;
	k && (r = A, Ce());
	var i = new Kr(e), a = n ? S : 0;
	function o(e, t) {
		if (k) {
			var n = Ee(r);
			if (e !== parseInt(n.substring(1))) {
				var a = Te();
				Se(a), i.anchor = a, xe(!1), i.ensure(e, t), xe(!0);
				return;
			}
		}
		i.ensure(e, t);
	}
	Tn(() => {
		var e = !1;
		t((t, n = 0) => {
			e = !0, o(n, t);
		}), e || o(-1, null);
	}, a);
}
//#endregion
//#region ../../node_modules/.bun/svelte@5.57.0/node_modules/svelte/src/internal/client/dom/blocks/key.js
var qr = Symbol("NaN");
function Jr(e, t, n) {
	k && Ce();
	var r = new Kr(e), i = !qe();
	Tn(() => {
		var e = t();
		e !== e && (e = qr), i && typeof e == "object" && e && (e = {}), r.ensure(e, n);
	});
}
//#endregion
//#region ../../node_modules/.bun/svelte@5.57.0/node_modules/svelte/src/internal/client/dom/blocks/each.js
function Yr(e, t) {
	return t;
}
function Xr(e, t, n) {
	for (var i = [], a = t.length, o, s = t.length, c = 0; c < a; c++) {
		let n = t[c];
		Nn(n, () => {
			if (o) {
				if (o.pending.delete(n), o.done.add(n), o.pending.size === 0) {
					var t = e.outrogroups;
					Zr(e, r(o.done)), t.delete(o), t.size === 0 && (e.outrogroups = null);
				}
			} else --s;
		}, !1);
	}
	if (s === 0) {
		var l = i.length === 0 && n !== null && e.pending.size === 0;
		if (l) {
			var u = n, d = u.parentNode;
			cn(d), d.append(u), e.items.clear();
		}
		Zr(e, t, !l);
	} else o = {
		pending: new Set(t),
		done: /* @__PURE__ */ new Set()
	}, (e.outrogroups ??= /* @__PURE__ */ new Set()).add(o);
}
function Zr(e, t, n = !0) {
	var r;
	if (e.pending.size > 0) {
		r = /* @__PURE__ */ new Set();
		for (let t of e.pending.values()) for (let n of t) r.add(e.items.get(n).e);
	}
	for (var i = 0; i < t.length; i++) {
		var a = t[i];
		r?.has(a) ? (a.f |= T, Ln(a, document.createDocumentFragment())) : An(t[i], n);
	}
}
var Qr;
function q(t, n, i, a, o, s = null) {
	var c = t, l = /* @__PURE__ */ new Map();
	if (n & 4) {
		var u = t;
		c = k ? Se(/* @__PURE__ */ on(u)) : u.appendChild(an());
	}
	k && Ce();
	var d = null, f = /* @__PURE__ */ _t(() => {
		var t = i();
		return e(t) ? t : t == null ? [] : r(t);
	}), p, m = /* @__PURE__ */ new Map(), h = !0;
	function g(e) {
		v.effect.f & 16384 || (v.pending.delete(e), v.fallback = d, ei(v, p, c, n, a), d !== null && (p.length === 0 ? d.f & 33554432 ? (d.f ^= T, ni(d, null, c)) : Fn(d) : Nn(d, () => {
			d = null;
		})));
	}
	function _(e) {
		v.pending.delete(e);
	}
	var v = {
		effect: Tn(() => {
			p = V(f);
			var e = p.length;
			let t = !1;
			k && Ee(c) === "[!" != (e === 0) && (c = Te(), Se(c), xe(!1), t = !0);
			for (var r = /* @__PURE__ */ new Set(), u = N, v = ln(), y = 0; y < e; y += 1) {
				k && A.nodeType === 8 && A.data === "]" && (c = A, t = !0, xe(!1));
				var b = p[y], x = a(b, y), S = h ? null : l.get(x);
				S ? (S.v && Kt(S.v, b), S.i && Kt(S.i, y), v && u.unskip_effect(S.e)) : (S = ti(l, h ? c : Qr ??= an(), b, x, y, o, n, i), h || (S.e.f |= T), l.set(x, S)), r.add(x);
			}
			if (e === 0 && s && !d && (h ? d = En(() => s(c)) : (d = En(() => s(Qr ??= an())), d.f |= T)), e > r.size && Me("", "", ""), k && e > 0 && Se(Te()), !h) {
				if (m.set(u, r), v) {
					for (let [e, t] of l) r.has(e) || u.skip_effect(t.e);
					u.oncommit(g), u.ondiscard(_);
				} else g(u);
			}
			t && xe(!0), V(f);
		}),
		flags: n,
		items: l,
		pending: m,
		outrogroups: null,
		fallback: d
	};
	h = !1, k && (c = A);
}
function $r(e) {
	for (; e !== null && !(e.f & 32);) e = e.next;
	return e;
}
function ei(e, t, n, i, a) {
	var o = !!(i & 8), s = t.length, c = e.items, l = $r(e.effect.first), u, d = null, f, p = [], m = [], h, g, _, v;
	if (o) for (v = 0; v < s; v += 1) h = t[v], g = a(h, v), _ = c.get(g).e, _.f & 33554432 || (_.nodes?.a?.measure(), (f ??= /* @__PURE__ */ new Set()).add(_));
	for (v = 0; v < s; v += 1) {
		if (h = t[v], g = a(h, v), _ = c.get(g).e, e.outrogroups !== null) for (let t of e.outrogroups) t.pending.delete(_), t.done.delete(_);
		if (_.f & 8192 && (Fn(_), o && (_.nodes?.a?.unfix(), (f ??= /* @__PURE__ */ new Set()).delete(_))), _.f & 33554432) {
			if (_.f ^= T, _ === l) ni(_, null, n);
			else {
				var y = d ? d.next : l;
				_ === e.effect.last && (e.effect.last = _.prev), _.prev && (_.prev.next = _.next), _.next && (_.next.prev = _.prev), ri(e, d, _), ri(e, _, y), ni(_, y, n), d = _, p = [], m = [], l = $r(d.next);
				continue;
			}
		}
		if (_ !== l) {
			if (u !== void 0 && u.has(_)) {
				if (p.length < m.length) {
					var b = m[0], x;
					d = b.prev;
					var S = p[0], C = p[p.length - 1];
					for (x = 0; x < p.length; x += 1) ni(p[x], b, n);
					for (x = 0; x < m.length; x += 1) u.delete(m[x]);
					ri(e, S.prev, C.next), ri(e, d, S), ri(e, C, b), l = b, d = C, --v, p = [], m = [];
				} else u.delete(_), ni(_, l, n), ri(e, _.prev, _.next), ri(e, _, d === null ? e.effect.first : d.next), ri(e, d, _), d = _;
				continue;
			}
			for (p = [], m = []; l !== null && l !== _;) (u ??= /* @__PURE__ */ new Set()).add(l), m.push(l), l = $r(l.next);
			if (l === null) continue;
		}
		_.f & 33554432 || p.push(_), d = _, l = $r(_.next);
	}
	if (e.outrogroups !== null) {
		for (let t of e.outrogroups) t.pending.size === 0 && (Zr(e, r(t.done)), e.outrogroups?.delete(t));
		e.outrogroups.size === 0 && (e.outrogroups = null);
	}
	if (l !== null || u !== void 0) {
		var w = [];
		if (u !== void 0) for (_ of u) _.f & 8192 || w.push(_);
		for (; l !== null;) !(l.f & 8192) && l !== e.fallback && w.push(l), l = $r(l.next);
		var E = w.length;
		if (E > 0) {
			var ee = i & 4 && s === 0 ? n : null;
			if (o) {
				for (v = 0; v < E; v += 1) w[v].nodes?.a?.measure();
				for (v = 0; v < E; v += 1) w[v].nodes?.a?.fix();
			}
			Xr(e, w, ee);
		}
	}
	o && Xe(() => {
		if (f !== void 0) for (_ of f) _.nodes?.a?.apply();
	});
}
function ti(e, t, n, r, i, a, o, s) {
	var c = o & 1 ? o & 16 ? Wt(n) : /* @__PURE__ */ Gt(n, !1, !1) : null, l = o & 2 ? Wt(i) : null;
	return {
		v: c,
		i: l,
		e: En(() => (a(t, c ?? n, l ?? i, s), () => {
			e.delete(r);
		}))
	};
}
function ni(e, t, n) {
	if (e.nodes) for (var r = e.nodes.start, i = e.nodes.end, a = t && !(t.f & 33554432) ? t.nodes.start : n; r !== null;) {
		var o = /* @__PURE__ */ sn(r);
		if (a.before(r), r === i) return;
		r = o;
	}
}
function ri(e, t, n) {
	t === null ? e.effect.first = n : t.next = n, n === null ? e.effect.last = t : n.prev = t;
}
function ii(e, t, n = !1, r = !1, i = !1, a = !1) {
	var o = e, s = "";
	if (n) {
		var c = e;
		k && (o = Se(/* @__PURE__ */ on(c)));
	}
	B(() => {
		var e = Gn;
		if (s === (s = t() ?? "")) {
			k && Ce();
			return;
		}
		if (n && !k) {
			e.nodes = null, c.innerHTML = s, s !== "" && jr(/* @__PURE__ */ on(c), c.lastChild);
			return;
		}
		if (e.nodes !== null && (jn(e.nodes.start, e.nodes.end), e.nodes = null), s !== "") {
			if (k) {
				for (var a = A.data, l = Ce(), u = l; l !== null && (l.nodeType !== 8 || l.data !== "");) u = l, l = /* @__PURE__ */ sn(l);
				if (l === null) throw ve(), fe;
				jr(A, u), o = Se(l);
				return;
			}
			var d = un(r ? "svg" : i ? "math" : "template", r ? he : i ? ge : void 0);
			d.innerHTML = s;
			var f = r || i ? d : d.content;
			if (jr(/* @__PURE__ */ on(f), f.lastChild), r || i) for (; /* @__PURE__ */ on(f);) o.before(/* @__PURE__ */ on(f));
			else o.before(f);
		}
	});
}
//#endregion
//#region ../../node_modules/.bun/svelte@5.57.0/node_modules/svelte/src/internal/client/dom/blocks/snippet.js
function ai(e, t, ...n) {
	var r = new Kr(e);
	Tn(() => {
		let e = t() ?? null;
		r.ensure(e, e && ((t) => e(t, ...n)));
	}, S);
}
//#endregion
//#region ../../node_modules/.bun/svelte@5.57.0/node_modules/svelte/src/internal/client/dom/blocks/svelte-component.js
function oi(e, t, n) {
	var r;
	k && (r = A, Ce());
	var i = new Kr(e);
	Tn(() => {
		var e = t() ?? null;
		if (k && Ee(r) === "[" != (e !== null)) {
			var a = Te();
			Se(a), i.anchor = a, xe(!1), i.ensure(e, e && ((t) => n(t, e))), xe(!0);
			return;
		}
		i.ensure(e, e && ((t) => n(t, e)));
	}, S);
}
//#endregion
//#region ../../node_modules/.bun/svelte@5.57.0/node_modules/svelte/src/internal/client/dom/css.js
function si(e, t) {
	Sn(() => {
		e = Gn?.parent?.nodes?.start ?? e;
		var n = e.getRootNode(), r = n.host ? n : n.head ?? n.ownerDocument.head;
		if (!r.querySelector("#" + t.hash)) {
			let e = un("style");
			e.id = t.hash, e.textContent = t.code, r.appendChild(e);
		}
	});
}
//#endregion
//#region ../../node_modules/.bun/svelte@5.57.0/node_modules/svelte/src/internal/client/dom/elements/actions.js
function ci(e, t, n) {
	Sn(() => {
		var r = mr(() => t(e, n?.()) || {});
		if (n && r?.update) {
			var i = !1, a = {};
			wn(() => {
				var e = n();
				hr(e), i && Oe(a, e) && (a = e, r.update(e));
			}), i = !0;
		}
		if (r?.destroy) return () => r.destroy();
	});
}
//#endregion
//#region ../../node_modules/.bun/clsx@2.1.1/node_modules/clsx/dist/clsx.mjs
function li(e) {
	var t, n, r = "";
	if (typeof e == "string" || typeof e == "number") r += e;
	else if (typeof e == "object") {
		if (Array.isArray(e)) {
			var i = e.length;
			for (t = 0; t < i; t++) e[t] && (n = li(e[t])) && (r && (r += " "), r += n);
		} else for (n in e) e[n] && (r && (r += " "), r += n);
	}
	return r;
}
function ui() {
	for (var e, t, n = 0, r = "", i = arguments.length; n < i; n++) (e = arguments[n]) && (t = li(e)) && (r && (r += " "), r += t);
	return r;
}
//#endregion
//#region ../../node_modules/.bun/svelte@5.57.0/node_modules/svelte/src/internal/shared/attributes.js
function di(e) {
	return typeof e == "object" ? ui(e) : e ?? "";
}
var fi = [..." 	\n\r\f\xA0\v﻿"];
function pi(e, t, n) {
	var r = e == null ? "" : "" + e;
	if (t && (r = r ? r + " " + t : t), n) {
		for (var i of Object.keys(n)) if (n[i]) r = r ? r + " " + i : i;
		else if (r.length) for (var a = i.length, o = 0; (o = r.indexOf(i, o)) >= 0;) {
			var s = o + a;
			(o === 0 || fi.includes(r[o - 1])) && (s === r.length || fi.includes(r[s])) ? r = (o === 0 ? "" : r.substring(0, o)) + r.substring(s + 1) : o = s;
		}
	}
	return r === "" ? null : r;
}
function mi(e, t = !1) {
	var n = t ? " !important;" : ";", r = "";
	for (var i of Object.keys(e)) {
		var a = e[i];
		a != null && a !== "" && (r += " " + i + ": " + a + n);
	}
	return r;
}
function hi(e) {
	return e[0] !== "-" || e[1] !== "-" ? e.toLowerCase() : e;
}
function gi(e, t) {
	if (t) {
		var n = "", r, i;
		if (Array.isArray(t) ? (r = t[0], i = t[1]) : r = t, e) {
			e = String(e).replaceAll(/\/\*.*?\*\//g, "").trim();
			var a = !1, o = 0, s = !1, c = [];
			r && c.push(...Object.keys(r).map(hi)), i && c.push(...Object.keys(i).map(hi));
			var l = 0, u = -1;
			let t = e.length;
			for (var d = 0; d < t; d++) {
				var f = e[d];
				if (s ? f === "/" && e[d - 1] === "*" && (s = !1) : a ? a === f && (a = !1) : f === "/" && e[d + 1] === "*" ? s = !0 : f === "\"" || f === "'" ? a = f : f === "(" ? o++ : f === ")" && o--, !s && a === !1 && o === 0) {
					if (f === ":" && u === -1) u = d;
					else if (f === ";" || d === t - 1) {
						if (u !== -1) {
							var p = hi(e.substring(l, u).trim());
							if (!c.includes(p)) {
								f !== ";" && d++;
								var m = e.substring(l, d).trim();
								n += " " + m + ";";
							}
						}
						l = d + 1, u = -1;
					}
				}
			}
		}
		return r && (n += mi(r)), i && (n += mi(i, !0)), n = n.trim(), n === "" ? null : n;
	}
	return e == null ? null : String(e);
}
//#endregion
//#region ../../node_modules/.bun/svelte@5.57.0/node_modules/svelte/src/internal/client/dom/elements/class.js
function J(e, t, n, r, i, a) {
	var o = e[oe];
	if (k || o !== n || o === void 0) {
		var s = pi(n, r, a);
		(!k || s !== e.getAttribute("class")) && (s == null ? e.removeAttribute("class") : t ? e.className = s : e.setAttribute("class", s)), e[oe] = n;
	} else if (a && i !== a) for (var c in a) {
		var l = !!a[c];
		(i == null || l !== !!i[c]) && e.classList.toggle(c, l);
	}
	return a;
}
//#endregion
//#region ../../node_modules/.bun/svelte@5.57.0/node_modules/svelte/src/internal/client/dom/elements/style.js
function _i(e, t = {}, n, r) {
	for (var i in n) {
		var a = n[i];
		t[i] !== a && (n[i] == null ? e.style.removeProperty(i) : e.style.setProperty(i, a, r));
	}
}
function vi(e, t, n, r) {
	var i = e[se];
	if (k || i !== t) {
		var a = gi(t, r);
		(!k || a !== e.getAttribute("style")) && (a == null ? e.removeAttribute("style") : e.style.cssText = a), e[se] = t;
	} else r && (Array.isArray(r) ? (_i(e, n?.[0], r[0]), _i(e, n?.[1], r[1], "important")) : _i(e, n, r));
	return r;
}
//#endregion
//#region ../../node_modules/.bun/svelte@5.57.0/node_modules/svelte/src/internal/client/dom/elements/bindings/select.js
function yi(e, t) {
	t ? e.hasAttribute("selected") || e.setAttribute("selected", "") : e.removeAttribute("selected");
}
function bi(t, n) {
	var r = t.__defaultValue, i = t.multiple, a = i ? r ?? [] : null;
	if (!i || e(a)) {
		var o = t.selectedIndex, s = n && i ? new Set(t.selectedOptions) : null;
		for (var c of t.options) {
			var l = wi(c);
			yi(c, i ? a.includes(l) : Qt(l, r));
		}
		if (n) {
			if (s !== null) for (c of t.options) {
				var u = s.has(c);
				c.selected !== u && (c.selected = u);
			}
			else t.selectedIndex !== o && (t.selectedIndex = o);
		}
	}
}
function xi(t, n, r = !1) {
	if (t.multiple) {
		if (n == null) return;
		if (!e(n)) return ye();
		for (var i of t.options) i.selected = n.includes(wi(i));
		return;
	}
	for (i of t.options) if (Qt(wi(i), n)) {
		i.selected = !0;
		return;
	}
	(!r || n !== void 0) && (t.selectedIndex = -1);
}
function Si(e) {
	var t = new MutationObserver((t) => {
		t.every(Ti) || ("__defaultValue" in e && bi(e, !1), "__value" in e && xi(e, e.__value));
	});
	t.observe(e, {
		childList: !0,
		subtree: !0,
		attributes: !0,
		attributeFilter: ["value"]
	}), vn(() => {
		t.disconnect();
	});
}
function Ci(e, t, n = t) {
	var r = /* @__PURE__ */ new WeakSet(), i = !0;
	lt(e, "change", (t) => {
		var i = t ? "[selected]" : ":checked", a;
		if (e.multiple) a = [].map.call(e.querySelectorAll(i), wi);
		else {
			var o = e.querySelector(i) ?? e.querySelector("option:not([disabled])");
			a = o && wi(o);
		}
		n(a), e.__value = a, N !== null && r.add(N);
	}), Sn(() => {
		var a = t();
		if (e === document.activeElement) {
			var o = N;
			if (r.has(o)) return;
		}
		if (xi(e, a, i), i && a === void 0) {
			var s = e.querySelector(":checked");
			s !== null && (a = wi(s), n(a));
		}
		e.__value = a, i = !1;
	});
}
function wi(e) {
	return "__value" in e ? e.__value : e.value;
}
function Ti(e) {
	if (e.target.closest("selectedcontent") !== null) return !0;
	if (e.type === "childList") {
		var t = [...e.addedNodes, ...e.removedNodes];
		return t.length > 0 && t.every((e) => e.nodeName === "SELECTEDCONTENT");
	}
	return !1;
}
//#endregion
//#region ../../node_modules/.bun/svelte@5.57.0/node_modules/svelte/src/internal/client/dom/elements/attributes.js
var Ei = Symbol("is custom element"), Di = Symbol("is html"), Oi = de ? "link" : "LINK", ki = de ? "progress" : "PROGRESS";
function Ai(e) {
	if (k) {
		var t = !1, n = () => {
			if (!t) {
				if (t = !0, e.hasAttribute("value")) {
					var n = e.value;
					Y(e, "value", null), e.value = n;
				}
				if (e.hasAttribute("checked")) {
					var r = e.checked;
					Y(e, "checked", null), e.checked = r;
				}
			}
		};
		e[le] = n, Xe(n), st();
	}
}
function ji(e, t) {
	var n = Mi(e);
	n.value !== (n.value = t ?? void 0) && (e.value !== t || t === 0 && e.nodeName === ki) && (e.value = t ?? "");
}
function Y(e, t, n, r) {
	var i = Mi(e);
	k && (i[t] = e.getAttribute(t), t === "src" || t === "srcset" || t === "href" && e.nodeName === Oi) || i[t] !== (i[t] = n) && (t === "loading" && (e[ie] = n), n == null ? e.removeAttribute(t) : typeof n != "string" && Pi(e).has(t) ? e[t] = n : e.setAttribute(t, n));
}
function Mi(e) {
	return e[ae] ??= {
		[Ei]: e.nodeName.includes("-"),
		[Di]: e.namespaceURI === me
	};
}
var Ni = /* @__PURE__ */ new Map();
function Pi(e) {
	var t = e.getAttribute("is") || e.nodeName, n = Ni.get(t);
	if (n) return n;
	Ni.set(t, n = /* @__PURE__ */ new Set());
	for (var r, i = e, a = Element.prototype; a !== i;) {
		for (var s in r = o(i), r) r[s].set && s !== "innerHTML" && s !== "textContent" && s !== "innerText" && n.add(s);
		i = l(i);
	}
	return n;
}
//#endregion
//#region ../../node_modules/.bun/svelte@5.57.0/node_modules/svelte/src/internal/client/dom/elements/bindings/input.js
function Fi(e, t, n = t) {
	var r = /* @__PURE__ */ new WeakSet();
	lt(e, "input", async (i) => {
		var a = i ? e.defaultValue : e.value;
		if (a = Li(e) ? Ri(a) : a, n(a), N !== null && r.add(N), await dr(), a !== (a = t())) {
			var o = e.selectionStart, s = e.selectionEnd, c = e.value.length;
			if (e.value = a ?? "", s !== null) {
				var l = e.value.length;
				o === s && s === c && l > c ? (e.selectionStart = l, e.selectionEnd = l) : (e.selectionStart = o, e.selectionEnd = Math.min(s, l));
			}
		}
	}), (k && e.defaultValue !== e.value || mr(t) == null && e.value) && (n(Li(e) ? Ri(e.value) : e.value), N !== null && r.add(N)), wn(() => {
		var n = t();
		if (e === document.activeElement) {
			var i = N;
			if (r.has(i)) return;
		}
		Li(e) && n === Ri(e.value) || (e.type !== "date" || n || e.value) && n !== e.value && (e.value = n ?? "");
	});
}
function Ii(e, t, n = t) {
	lt(e, "change", (t) => {
		n(t ? e.defaultChecked : e.checked);
	}), (k && e.defaultChecked !== e.checked || mr(t) == null) && n(e.checked), wn(() => {
		e.checked = !!t();
	});
}
function Li(e) {
	var t = e.type;
	return t === "number" || t === "range";
}
function Ri(e) {
	return e === "" ? null : +e;
}
var zi = /* @__PURE__ */ new class e {
	#e = /* @__PURE__ */ new WeakMap();
	#t;
	#n;
	static entries = /* @__PURE__ */ new WeakMap();
	constructor(e) {
		this.#n = e;
	}
	observe(e, t) {
		var n = this.#e.get(e) || /* @__PURE__ */ new Set();
		return n.add(t), this.#e.set(e, n), this.#r().observe(e, this.#n), () => {
			var n = this.#e.get(e);
			n.delete(t), n.size === 0 && (this.#e.delete(e), this.#t.unobserve(e));
		};
	}
	#r() {
		return this.#t ??= new ResizeObserver((t) => {
			for (var n of t) {
				e.entries.set(n.target, n);
				for (var r of this.#e.get(n.target) || []) r(n);
			}
		});
	}
}({ box: "border-box" });
function Bi(e, t, n) {
	var r = zi.observe(e, () => n(e[t]));
	Sn(() => (mr(() => n(e[t])), r));
}
//#endregion
//#region ../../node_modules/.bun/svelte@5.57.0/node_modules/svelte/src/internal/client/dom/elements/bindings/this.js
function Vi(e, t) {
	return e === t || e?.[O] === t;
}
function Hi(e = Ke(), t, n, r) {
	var i = He.r, a = Gn;
	return Sn(() => {
		var o, s;
		return wn(() => {
			o = s, s = r?.() || [], mr(() => {
				Vi(n(...s), e) || (t(e, ...s), o && Vi(n(...o), e) && t(null, ...o));
			});
		}), () => {
			let r = a;
			for (; r !== i && r.parent !== null && r.parent.f & 33554432;) r = r.parent;
			let o = () => {
				s && Vi(n(...s), e) && t(null, ...s);
			}, c = r.teardown;
			r.teardown = () => {
				o(), c?.();
			};
		};
	}), e;
}
//#endregion
//#region ../../node_modules/.bun/svelte@5.57.0/node_modules/svelte/src/internal/client/reactivity/props.js
function X(e, t, n, r) {
	var i = !0, o = !!(n & 8), s = !!(n & 16), c = r, l = !0, u = void 0, d = () => s && i ? (u ??= /* @__PURE__ */ mt(r), V(u)) : (l && (l = !1, c = s ? mr(r) : r), c);
	let f;
	if (o) {
		var p = O in e || re in e;
		f = a(e, t)?.set ?? (p && t in e ? (n) => e[t] = n : void 0);
	}
	var m, h = !1;
	o ? [m, h] = it(() => e[t]) : m = e[t], m === void 0 && r !== void 0 && (m = d(), f && (i && Le(t), f(m)));
	var g = i ? () => {
		var n = e[t];
		return n === void 0 ? d() : (l = !0, n);
	} : () => {
		var n = e[t];
		return n !== void 0 && (c = void 0), n === void 0 ? c : n;
	};
	if (i && !(n & 4)) return g;
	if (f) {
		var _ = e.$$legacy;
		return (function(e, t) {
			return arguments.length > 0 ? ((!i || !t || _ || h) && f(t ? g() : e), e) : g();
		});
	}
	var v = !1, y = (n & 1 ? mt : _t)(() => (v = !1, g()));
	o && V(y);
	var b = Gn;
	return (function(e, t) {
		if (arguments.length > 0) {
			let n = t ? V(y) : i && o ? Xt(e) : e;
			return F(y, n), v = !0, c !== void 0 && (c = n), e;
		}
		return Bn && v || b.f & 16384 ? y.v : V(y);
	});
}
function Ui(e) {
	He === null && Ae("onMount"), yn(() => {
		let t = mr(e);
		if (typeof t == "function") return t;
	});
}
function Wi(e) {
	He === null && Ae("onDestroy"), Ui(() => () => mr(e));
}
//#endregion
//#region ../openclaw-plugin/src/contract.ts
var Gi = "self-improvement-loop", Ki = /* @__PURE__ */ RegExp("^api/[A-Za-z]+(?:/[A-Za-z]+)*$"), qi = Object.freeze({
	ops: "meta",
	"health.report": "installation",
	"health.build": "installation",
	"worlds.list": "filtered",
	"config.get": "filtered",
	"config.set": "installation",
	"llm.get": "installation",
	"llm.set": "installation",
	"llm.status": "world",
	"llm.use": "installation",
	"queue.list": "filtered",
	"queue.skip": "session",
	"queue.clear": "installation",
	"queue.unclear": "installation",
	"history.series": "world",
	"queue.detail": "session",
	"worker.status": "filtered",
	"loop.run": "world",
	"curriculum.plan": "world",
	"curriculum.run": "world",
	"reflections.list": "world",
	"reflections.get": "world",
	"reflections.count": "world",
	"aliases.get": "world",
	"aliases.set": "world",
	"aliases.suggest": "world",
	"review.queue": "world",
	"review.detail": "world",
	"review.diff": "world",
	"skill.accept": "world",
	"skill.reject": "world",
	"router.rehome": "world",
	"router.retire": "world",
	"router.delete": "world",
	"router.inventory": "world",
	"artifacts.scorecards": "world",
	"artifacts.rebuild": "world",
	"feedback.add": "world",
	"lessons.list": "world",
	"logs.tail": "installation",
	"review.revise": "world",
	"artifacts.preview": "world",
	"artifacts.external": "world",
	"artifacts.externalPreview": "world",
	"artifacts.verify": "world",
	"artifacts.refine": "world",
	"lessons.projects": "world",
	"lessons.context": "world",
	"lessons.browse": "world",
	"lessons.get": "lessonKey",
	"lessons.locate": "lessonKey",
	"lessons.history": "lessonKey",
	"lessons.receipt": "lessonKey",
	"lessons.store": "meta",
	"lessons.capture": "mutation",
	"lessons.edit": "mutation",
	"lessons.setImportant": "mutation",
	"lessons.acknowledgeSource": "mutation",
	"lessons.purge": "mutation",
	"console.bootstrap": "installation",
	"console.page": "world",
	"console.proposalPage": "world"
});
Object.freeze({ "config.set": "config.set is not available through the gateway: it would write config.yaml from a view that holds only this world. Edit config.yaml with standalone `sil web` or the sil CLI." });
function Ji(e) {
	return Object.hasOwn(qi, e) ? qi[e] : void 0;
}
function Yi(e) {
	return typeof e == "string" && e.length <= 128 && Ki.test(e);
}
function Xi(e) {
	return e.slice(4).split("/").join(".");
}
function Zi(e, t) {
	let n = Ji(e) === "installation";
	return t === "read" ? n ? "sil.adminGet" : "sil.get" : n ? "sil.admin" : "sil.post";
}
//#endregion
//#region src/app.css?inline
var Qi = ":root{--lightningcss-light:initial;--lightningcss-dark: ;color-scheme:light;--bg:#f7f8fa;--surface:#fff;--panel:#f3f5f8;--hover:#eef1f5;--fg:#16191f;--fg-soft:#414a59;--muted:#6b7482;--border:#e1e5eb;--border-strong:#c9cfd8;--accent:#0d6f72;--accent-ink:#fff;--accent-soft:#0d6f721a;--ok:#1a7f37;--warn:#9a6700;--err:#cf222e;--ok-soft:#1a7f371c;--warn-soft:#9a67001f;--err-soft:#cf222e1a;--font-ui:Inter, ui-sans-serif, system-ui, -apple-system, \"Segoe UI\", Roboto, \"Helvetica Neue\", sans-serif;--font-mono:ui-monospace, SFMono-Regular, \"SF Mono\", Menlo, \"Cascadia Mono\", \"Roboto Mono\", monospace;--fs-xs:.75rem;--fs-sm:.8125rem;--fs-base:.875rem;--fs-md:1rem;--fs-lg:1.25rem;--fs-xl:1.625rem;--r-sm:4px;--r-md:6px;--r-lg:8px;--shadow:0 1px 2px #1018280f, 0 8px 24px #1018281f;--rail-width:14.5rem;--rail-width-compact:3.75rem;--bar-height:3rem;--control-height:2rem}[data-theme=dark]{--lightningcss-light: ;--lightningcss-dark:initial;color-scheme:dark;--bg:#0d0f13;--surface:#14171d;--panel:#181c23;--hover:#1f242d;--fg:#e6e9ef;--fg-soft:#b3bbc8;--muted:#8b94a5;--border:#252a33;--border-strong:#363d49;--accent:#4cc2bd;--accent-ink:#06211f;--accent-soft:#4cc2bd21;--ok:#3fb950;--warn:#d29922;--err:#f4574c;--ok-soft:#3fb95024;--warn-soft:#d2992224;--err-soft:#f4574c24;--shadow:0 1px 2px #00000059, 0 10px 30px #00000073}*,:before,:after{box-sizing:border-box}body{font:var(--fs-base) / 1.5 var(--font-ui);background:var(--bg);color:var(--fg);-webkit-font-smoothing:antialiased;text-rendering:optimizelegibility;margin:0}h1,h2,h3,h4{letter-spacing:-.01em;font-weight:600}a{color:var(--accent)}code,.mono{font-family:var(--font-mono);font-size:.92em}:focus-visible{outline:2px solid var(--accent);outline-offset:1px;border-radius:2px}::selection{background:var(--accent-soft)}*{scrollbar-width:thin;scrollbar-color:var(--border-strong) transparent}::-webkit-scrollbar{width:10px;height:10px}::-webkit-scrollbar-thumb{background:var(--border-strong);background-clip:content-box;border:3px solid #0000;border-radius:999px}svg.icon{flex:none}.visually-hidden{clip:rect(0 0 0 0);white-space:nowrap;width:1px;height:1px;position:absolute;overflow:hidden}.app{grid-template-columns:var(--rail-width) minmax(0, 1fr);min-height:100vh;display:grid}.rail{z-index:10;border-right:1px solid var(--border);background:var(--surface);flex-direction:column;height:100vh;display:flex;position:sticky;top:0}.brand{height:var(--bar-height);border-bottom:1px solid var(--border);flex:none;align-items:center;gap:.6rem;padding:0 .85rem;display:flex}.brand__mark{border-radius:var(--r-md);background:var(--accent);width:1.6rem;height:1.6rem;color:var(--accent-ink);letter-spacing:.02em;flex:none;place-items:center;font-size:.7rem;font-weight:700;display:inline-grid}.brand__text{flex-direction:column;min-width:0;line-height:1.2;display:flex}.brand__name{font-size:var(--fs-sm);white-space:nowrap;margin:0;font-weight:600}.brand__version{color:var(--muted);font-family:var(--font-mono);font-size:.65rem}.rail__nav{flex-direction:column;flex:1;gap:1rem;padding:.75rem .5rem;display:flex;overflow-y:auto}.rail__group{flex-direction:column;gap:2px;display:flex}.rail__label{font-size:var(--fs-xs);color:var(--muted);margin:0;padding:0 .6rem .3rem;font-weight:500}.rail__link{border-radius:var(--r-md);height:2rem;color:var(--fg-soft);font-size:var(--fs-sm);align-items:center;gap:.65rem;padding:0 .6rem;font-weight:500;text-decoration:none;display:flex}.rail__link:hover{background:var(--hover);color:var(--fg)}.rail__link.is-active{background:var(--accent-soft);color:var(--accent)}.rail__text{white-space:nowrap;flex:1}.rail__count{background:var(--accent);min-width:1.25rem;color:var(--accent-ink);font-variant-numeric:tabular-nums;text-align:center;border-radius:999px;padding:0 .35rem;font-size:.7rem;font-weight:600;line-height:1.25rem}.rail__foot{border-top:1px solid var(--border);flex-direction:column;flex:none;gap:.6rem;padding:.7rem .85rem;display:flex}.status-line{font-size:var(--fs-xs);color:var(--fg-soft);align-items:center;gap:.45rem;min-width:0;margin:0;display:flex}.status-line span:last-child{text-overflow:ellipsis;white-space:nowrap;overflow:hidden}.segmented{border:1px solid var(--border);border-radius:var(--r-md);background:var(--bg);align-self:flex-start;padding:2px;display:inline-flex}.segmented button{border-radius:var(--r-sm);width:1.75rem;height:1.4rem;min-height:0;box-shadow:none;color:var(--muted);background:0 0;border:none;place-items:center;padding:0;display:inline-grid}.segmented button:hover:not(:disabled){color:var(--fg);background:var(--hover)}.segmented button[aria-pressed=true]{background:var(--surface);color:var(--accent);box-shadow:0 0 0 1px var(--border)}.rail__note{color:var(--muted);margin:0;font-size:.7rem;line-height:1.4}.scrim{display:none}.column{flex-direction:column;min-width:0;display:flex}.topbar{z-index:5;height:var(--bar-height);border-bottom:1px solid var(--border);background:color-mix(in srgb, var(--surface) 92%, transparent);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);align-items:center;gap:.75rem;padding:0 1.5rem;display:flex;position:sticky;top:0}.crumbs{min-width:0;font-size:var(--fs-sm);color:var(--muted);white-space:nowrap;align-items:center;gap:.4rem;margin:0;display:flex}.crumbs strong{color:var(--fg);font-weight:600}.topbar__tools{align-items:center;gap:.5rem;margin-left:auto;display:flex}.icon-button{width:var(--control-height);color:var(--fg-soft);place-items:center;padding:0;display:inline-grid}.menu-button{display:none}main{width:100%;max-width:80rem;padding:1.5rem 1.5rem 3rem}.page-head{margin:0 0 1.25rem}.page-head h1{font-size:var(--fs-lg);margin:0}.page-head p{max-width:70ch;color:var(--muted);font-size:var(--fs-sm);margin:.2rem 0 0}select,input,textarea,button{font:inherit;color:inherit;background:var(--surface);border:1px solid var(--border-strong);border-radius:var(--r-md);padding:.3rem .6rem}select,input:not([type=checkbox],[type=radio]),button{min-height:var(--control-height)}select:hover,input:hover,textarea:hover{border-color:var(--muted)}select:focus-visible,input:focus-visible,textarea:focus-visible{border-color:var(--accent);box-shadow:0 0 0 3px var(--accent-soft);outline:none}input::placeholder,textarea::placeholder{color:var(--muted)}input[type=checkbox],input[type=radio]{accent-color:var(--accent)}textarea{font-family:var(--font-mono);font-size:var(--fs-sm);line-height:1.55}button{cursor:pointer;font-size:var(--fs-sm);border-color:var(--border);justify-content:center;align-items:center;gap:.4rem;padding:0 .75rem;font-weight:500;transition:background-color .12s,border-color .12s,color .12s;display:inline-flex;box-shadow:0 1px #1018280a}button:hover:not(:disabled){background:var(--hover);border-color:var(--border-strong)}button:disabled{opacity:.45;cursor:not-allowed}button.primary{background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}button.primary:hover:not(:disabled){background:var(--accent);border-color:var(--accent);filter:brightness(1.08)}button.danger{color:var(--err)}button.danger:hover:not(:disabled){border-color:var(--err);background:var(--err-soft)}button.ghost{box-shadow:none;color:var(--muted);background:0 0;border-color:#0000}button.ghost:hover:not(:disabled){background:var(--hover);color:var(--fg)}button.small{min-height:1.6rem;font-size:var(--fs-xs);padding:0 .5rem}.toolbar,.actions{flex-wrap:wrap;align-items:center;gap:.5rem;margin:0 0 1rem;display:flex}.toolbar__spacer{margin-left:auto}.control{color:var(--muted);font-size:var(--fs-sm);align-items:center;gap:.35rem;display:flex}.field{flex-direction:column;gap:.3rem;max-width:44rem;margin-bottom:.9rem;display:flex}.field label{font-size:var(--fs-xs);color:var(--fg-soft);font-weight:500}.field .hint{font-size:var(--fs-xs);color:var(--muted)}.panel{border:1px solid var(--border);border-radius:var(--r-lg);background:var(--surface);margin-bottom:1rem;overflow:hidden}.panel__head{border-bottom:1px solid var(--border);flex-wrap:wrap;align-items:center;gap:.6rem;min-height:2.75rem;padding:.5rem 1rem;display:flex}.panel__head h3,.panel__head h4{font-size:var(--fs-sm);margin:0}.panel__head .spacer{margin-left:auto}.panel__body{padding:1rem}.panel__body>:first-child{margin-top:0}.panel__body>:last-child{margin-bottom:0}.card{border:1px solid var(--border);border-radius:var(--r-lg);background:var(--surface);margin-bottom:1rem;padding:.9rem 1rem}.section-title{font-size:var(--fs-md);margin:1.75rem 0 .5rem}.section-note{color:var(--muted);font-size:var(--fs-sm);max-width:70ch;margin:-.25rem 0 .9rem}.split{grid-template-columns:minmax(15rem,22rem) minmax(0,1fr);align-items:start;gap:1rem;display:grid}.split>*{min-width:0}.grid{grid-template-columns:repeat(auto-fit,minmax(19rem,1fr));align-items:start;gap:1rem;display:grid}.table-wrap{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:var(--fs-sm)}th,td{text-align:left;border-bottom:1px solid var(--border);vertical-align:top;padding:.5rem .75rem}thead th{background:var(--panel);color:var(--muted);font-size:var(--fs-xs);white-space:nowrap;font-weight:500;position:sticky;top:0}tbody tr:last-child td{border-bottom:none}tbody tr:hover td{background:var(--hover)}td.num,th.num{text-align:right;font-variant-numeric:tabular-nums}.badge{border-radius:var(--r-sm);background:var(--panel);border:1px solid var(--border);height:1.25rem;font-size:var(--fs-xs);color:var(--fg-soft);white-space:nowrap;align-items:center;padding:0 .45rem;font-weight:500;display:inline-flex}.badge.accent{background:var(--accent-soft);color:var(--accent);border-color:#0000}.chip{border:1px solid var(--border);height:1.35rem;font-size:var(--fs-xs);color:var(--fg-soft);white-space:nowrap;border-radius:999px;align-items:center;gap:.3rem;margin:0 .25rem .25rem 0;padding:0 .55rem;font-weight:500;display:inline-flex}.chip strong{color:var(--fg);font-variant-numeric:tabular-nums;font-weight:600}.chip.ok{background:var(--ok-soft);color:var(--ok);border-color:#0000}.chip.warn{background:var(--warn-soft);color:var(--warn);border-color:#0000}.chip.err{background:var(--err-soft);color:var(--err);border-color:#0000}.chip.accent{background:var(--accent-soft);color:var(--accent);border-color:#0000}.dot{background:var(--muted);border-radius:999px;flex:none;width:.5rem;height:.5rem}.dot.ok{background:var(--ok);box-shadow:0 0 0 3px var(--ok-soft)}.dot.warn{background:var(--warn);box-shadow:0 0 0 3px var(--warn-soft)}.dot.err{background:var(--err);box-shadow:0 0 0 3px var(--err-soft)}.dot.busy{background:var(--accent);box-shadow:0 0 0 3px var(--accent-soft);animation:1.4s ease-in-out infinite pulse}@keyframes pulse{50%{opacity:.45}}.meta{color:var(--muted);font-size:var(--fs-xs);flex-wrap:wrap;align-items:center;gap:.75rem;display:flex}.kv{font-size:var(--fs-sm);grid-template-columns:minmax(6rem,auto) minmax(0,1fr);gap:.4rem 1rem;display:grid}.kv dt{color:var(--muted)}.kv dd{font-family:var(--font-mono);font-size:var(--fs-xs);overflow-wrap:anywhere;margin:0}.list{margin:0;padding:0;list-style:none}.list>li{border-bottom:1px solid var(--border);padding:.5rem 0}.list>li:last-child{border-bottom:none}.list button.row{text-align:left;width:100%;min-height:0;box-shadow:none;background:0 0;border:none;border-left:2px solid #0000;border-radius:0;padding:.5rem .75rem;font-weight:400;display:block}.list button.row:hover{background:var(--hover);border-left-color:var(--border-strong)}.list button.row.selected{background:var(--accent-soft);border-left-color:var(--accent)}.row__title{align-items:center;gap:.4rem;font-weight:600;display:flex}.row__title .grow{text-overflow:ellipsis;white-space:nowrap;overflow:hidden}.scroll-list{max-height:min(60vh,34rem);overflow-y:auto}.empty{border:1px dashed var(--border-strong);border-radius:var(--r-lg);color:var(--muted);font-size:var(--fs-sm);text-align:center;padding:1.5rem 1.25rem}.empty strong{color:var(--fg);font-size:var(--fs-base);margin-bottom:.2rem;display:block}.muted{color:var(--muted)}.error-text{color:var(--err)}.ok-text{color:var(--ok)}.warn-text{color:var(--warn)}.notice{border-radius:var(--r-md);font-size:var(--fs-sm);border:1px solid #0000;border-left-width:3px;gap:.5rem;margin:0 0 .9rem;padding:.6rem .8rem;display:flex}.notice.error{background:var(--err-soft);border-left-color:var(--err);color:var(--err)}.notice.warn{background:var(--warn-soft);border-left-color:var(--warn);color:var(--warn)}pre{background:var(--panel);border:1px solid var(--border);border-radius:var(--r-md);overflow-wrap:anywhere;white-space:pre-wrap;font:var(--fs-xs) / 1.6 var(--font-mono);padding:.75rem .9rem;overflow-x:auto}pre.diff .add{color:var(--ok)}pre.diff .del{color:var(--err)}pre.diff .hunk{color:var(--accent)}.body-doc{font-size:var(--fs-base);max-width:76ch}.body-doc h1,.body-doc h2,.body-doc h3{font-size:var(--fs-md);margin:1rem 0 .35rem}.body-doc p{margin:0 0 .7rem}.body-doc ul{margin:.2rem 0 .7rem 1.1rem;padding:0}.body-doc li{margin-bottom:.2rem}.toast{z-index:60;border:1px solid var(--border-strong);border-left:3px solid var(--err);border-radius:var(--r-md);background:var(--surface);max-width:26rem;color:var(--fg);font-size:var(--fs-sm);box-shadow:var(--shadow);opacity:0;pointer-events:none;padding:.65rem .9rem;transition:opacity .15s,transform .15s;position:fixed;bottom:1.25rem;right:1.25rem;transform:translateY(.5rem)}.toast.show{opacity:1;transform:translateY(0)}.toast.info{border-left-color:var(--accent)}.toast.ok{border-left-color:var(--ok)}@media (width<=64rem){.app{grid-template-columns:var(--rail-width-compact) minmax(0, 1fr)}.brand{justify-content:center;padding:0}.brand__text,.rail__label,.rail__text,.rail__note,.status-line span:last-child{display:none}.rail__nav{gap:.6rem}.rail__link{justify-content:center;padding:0;position:relative}.rail__count{min-width:1rem;font-size:.6rem;line-height:1rem;position:absolute;top:0;right:0}.rail__foot{align-items:center;padding:.7rem 0}.status-line{justify-content:center}.segmented{flex-direction:column;align-self:center}}@media (width<=45rem){.app{grid-template-columns:minmax(0,1fr)}.rail{z-index:50;width:var(--rail-width);transition:transform .16s;position:fixed;inset:0 auto 0 0;transform:translate(-100%)}.app.nav-open .rail{box-shadow:var(--shadow);transform:translate(0)}.app.nav-open .scrim{z-index:45;box-shadow:none;background:#00000059;border:none;border-radius:0;display:block;position:fixed;inset:0}.brand{justify-content:flex-start;padding:0 .85rem}.brand__text,.rail__label,.rail__text,.rail__note,.status-line span:last-child{display:revert}.rail__link{justify-content:flex-start;padding:0 .6rem}.rail__count{min-width:1.25rem;font-size:.7rem;line-height:1.25rem;position:static}.rail__foot{align-items:stretch;padding:.7rem .85rem}.status-line{justify-content:flex-start}.segmented{flex-direction:row;align-self:flex-start}.menu-button{display:inline-grid}.topbar{padding:0 .75rem}.crumbs .crumbs__world{display:none}main{padding:1rem .9rem 2.5rem}}@media (width<=60rem){.split{grid-template-columns:minmax(0,1fr)}}@media (prefers-reduced-motion:reduce){*,:before,:after{transition-duration:.01ms!important;animation-duration:.01ms!important;animation-iteration-count:1!important}}.skeleton{vertical-align:middle;background:linear-gradient(90deg, var(--hover) 0%, var(--border) 50%, var(--hover) 100%);background-size:200% 100%;animation:1.2s ease-in-out infinite skeleton-shimmer;display:inline-block}@keyframes skeleton-shimmer{0%{background-position:100% 0}to{background-position:-100% 0}}.drawer-scrim{z-index:55;background:#00000059;position:fixed;inset:0}.drawer{background:var(--surface);border-left:1px solid var(--border-strong);max-width:100vw;box-shadow:var(--shadow);z-index:56;outline:none;flex-direction:column;display:flex;position:fixed;top:0;bottom:0;right:0}.drawer__head{border-bottom:1px solid var(--border);justify-content:space-between;align-items:center;gap:1rem;padding:.8rem 1rem;display:flex}.drawer__head h2{font-size:var(--fs-lg);text-overflow:ellipsis;white-space:nowrap;margin:0;overflow:hidden}.drawer__body{flex:1;padding:1rem;overflow:auto}.chart{border:1px solid var(--border);border-radius:var(--r-lg);background:var(--surface);margin:0;padding:.85rem 1rem}.chart__title{font-size:var(--fs-sm);color:var(--fg-soft);margin:0 0 .6rem;font-weight:600}.chart__svg{width:100%;display:block}.chart__plot{align-items:stretch;gap:.5rem;display:flex}.chart__plot .chart__svg{flex:1;min-width:0}.chart__yaxis{text-align:right;font-size:var(--fs-xs);color:var(--muted);font-variant-numeric:tabular-nums;flex-direction:column;flex:none;justify-content:space-between;display:flex}.chart__xaxis{font-size:var(--fs-xs);color:var(--muted);justify-content:space-between;margin-top:.3rem;display:flex}.chart__gridline{stroke:var(--border)}.chart__baseline{stroke:var(--border-strong)}.chart__empty{border:1px dashed var(--border-strong);border-radius:var(--r-md);min-height:80px;color:var(--muted);font-size:var(--fs-sm);place-items:center;display:grid}.chart__legend{font-size:var(--fs-xs);color:var(--muted);flex-wrap:wrap;gap:.35rem .9rem;margin:.6rem 0 0;padding:0;list-style:none;display:flex}.chart__legend li{align-items:center;gap:.35rem;display:flex}.chart__legend strong{color:var(--fg);font-variant-numeric:tabular-nums}.chart__swatch{border-radius:2px;flex:none;width:.6rem;height:.6rem}.page-head{view-transition-name:page-head}.pane-transition{view-transition-name:pane}::view-transition-old(pane){animation-name:pane-fade-out;animation-duration:.12s;animation-timing-function:ease}::view-transition-new(pane){animation-name:pane-fade-in;animation-duration:.16s;animation-timing-function:ease}@keyframes pane-fade-in{0%{opacity:0;transform:translateY(6px)}to{opacity:1;transform:translateY(0)}}@keyframes pane-fade-out{to{opacity:0}}:root{--surface-page:var(--bg);--surface-panel:var(--surface);--surface-raised:var(--panel);--surface-hover:var(--hover);--text-primary:var(--fg);--text-secondary:var(--fg-soft);--text-muted:var(--muted);--accent-subtle:var(--accent-soft);--accent-text:var(--accent);--on-accent:var(--accent-ink);--success:var(--ok);--warning:var(--warn);--danger:var(--err);--danger-subtle:var(--err-soft);--info:var(--accent);--radius-sm:var(--r-sm);--radius-md:var(--r-md);--radius-lg:var(--r-lg);--space-1:.25rem;--space-2:.5rem;--space-3:.75rem;--space-6:1.5rem;--space-12:3rem;--font-sans:var(--font-ui);--text-12:var(--fs-xs);--text-13:var(--fs-sm);--text-14:var(--fs-base);--shadow-sm:var(--shadow);--lv-surface-page:var(--bg);--lv-surface-panel:var(--surface);--lv-surface-raised:var(--panel);--lv-surface-hover:var(--hover);--lv-border:var(--border);--lv-border-strong:var(--border-strong);--lv-text-primary:var(--fg);--lv-text-secondary:var(--fg-soft);--lv-text-muted:var(--muted);--lv-accent:var(--accent);--lv-accent-subtle:var(--accent-soft);--lv-accent-text:var(--accent);--lv-on-accent:var(--accent-ink);--lv-success:var(--ok);--lv-warning:var(--warn);--lv-danger:var(--err);--lv-danger-subtle:var(--err-soft);--lv-info:var(--accent);--lv-radius-sm:var(--r-sm);--lv-radius-md:var(--r-md);--lv-radius-lg:var(--r-lg);--lv-space-1:.25rem;--lv-space-2:.5rem;--lv-space-3:.75rem;--lv-space-6:1.5rem;--lv-space-12:3rem;--lv-font-sans:var(--font-ui);--lv-font-mono:var(--font-mono);--lv-text-12:var(--fs-xs);--lv-text-13:var(--fs-sm);--lv-text-14:var(--fs-base);--lv-shadow-sm:var(--shadow)}.queue-updated{color:var(--muted);font-size:var(--fs-xs);font-variant-numeric:tabular-nums}.queue-status-error{font-size:var(--fs-xs);margin:.5rem 0 0}.queue-list>li{padding:0}button.queue-row{width:100%;min-height:0;box-shadow:none;text-align:left;background:0 0;border:0;border-left:2px solid #0000;border-radius:0;padding:.55rem .75rem;font-weight:400;display:block}button.queue-row:hover:not(:disabled){border-left-color:var(--border-strong);background:var(--hover)}.queue-entry-cwd{text-overflow:ellipsis;white-space:nowrap;margin:.15rem 0;overflow:hidden}.queue-row-actions{justify-content:flex-end;padding:0 .75rem .5rem;display:flex}.queue-preview-section{margin-top:1.5rem}.queue-preview-section h3{font-size:var(--fs-sm);margin:0 0 .5rem}.transcript-list pre{margin:.4rem 0 0}.lesson-text{max-width:78ch;margin:.15rem 0 0}.lesson-text--clamped{-webkit-line-clamp:2;-webkit-box-orient:vertical;display:-webkit-box;overflow:hidden}.lessons-card__body{max-height:34rem;overflow-y:auto}.lessons-search{margin-bottom:.75rem}.lessons-actions{margin:.75rem 0 0}";
//#endregion
//#region ../../node_modules/.bun/svelte@5.57.0/node_modules/svelte/src/internal/disclose-version.js
typeof window < "u" && ((window.__svelte ??= {}).v ??= /* @__PURE__ */ new Set()).add("5");
//#endregion
//#region src/lib/embed.ts
function $i(e) {
	let t = e ?? (typeof window > "u" ? void 0 : window);
	if (!t) return !1;
	try {
		return t.self !== t.top;
	} catch {
		return !0;
	}
}
var ea = class extends Error {
	constructor() {
		super("The embedded console is read only."), this.name = "ReadOnlyError";
	}
};
function ta(e, t) {
	if (e !== "GET" && e !== "HEAD" && (ra || $i(t))) throw new ea();
}
var na = $i(), ra = !1;
function ia(e) {
	ra = e, na = e || $i();
}
function aa(e) {
	return e.origin + e.pathname + "#/review";
}
//#endregion
//#region src/lib/runtime.ts
var oa = {
	gateway: !1,
	fetch: (e, t) => globalThis.fetch(e, t),
	base: () => window.location.href,
	overlayRoot: () => document.body,
	themeRoot: () => document.documentElement
};
function sa(e) {
	Object.assign(oa, e);
}
//#endregion
//#region src/lib/api.ts
var ca = "sil-token", la = "", ua = null;
function da() {
	return !la && !oa.gateway && pa(), {
		"X-SIL-Local": "1",
		"X-SIL-Token": la
	};
}
function fa(e) {
	let t = e.replace(/^#/, "");
	return t.startsWith("/") ? "" : t;
}
function pa() {
	if (oa.gateway) return "";
	let e = fa(window.location.hash);
	if (e) {
		la = e;
		try {
			sessionStorage.setItem(ca, la);
		} catch {}
		return history.replaceState(null, "", window.location.pathname + window.location.search), la;
	}
	try {
		la = sessionStorage.getItem(ca) ?? "";
	} catch {
		la = "";
	}
	return la;
}
var ma = "r";
function ha(e) {
	let t = new URL(window.location.href);
	t.searchParams.set(ma, e ?? String(Date.now())), window.location.replace(t.toString());
}
function ga() {
	if (oa.gateway) return;
	let e = new URL(window.location.href);
	e.searchParams.has(ma) && (e.searchParams.delete(ma), history.replaceState(null, "", e.pathname + e.search + e.hash));
}
async function _a() {
	if (ua) return ua;
	let e = await oa.fetch(va("api/ops"), { headers: da() });
	if (!e.ok) throw Error(`could not load /api/ops: HTTP ${e.status}`);
	let t = await e.json();
	return ua = new Map(t.map((e) => [e.name, e])), ua;
}
function va(e) {
	return new URL(e, oa.base());
}
function ya(e) {
	return "api/" + e.replace(/\./g, "/");
}
async function Z(e, t = {}) {
	let n = (await _a()).get(e);
	if (!n) throw Error(`unknown op: ${e}`);
	let r = da(), i;
	if (n.tier === "read") {
		let n = va(ya(e));
		for (let [e, r] of Object.entries(t)) r != null && n.searchParams.set(e, String(r));
		i = await oa.fetch(n, { headers: r });
	} else ta("POST"), i = await oa.fetch(va(ya(e)), {
		method: "POST",
		headers: {
			...r,
			"Content-Type": "application/json"
		},
		body: JSON.stringify(t)
	});
	if (!i.ok) {
		let e = await i.json().catch(() => ({ detail: i.statusText }));
		throw Error(e.detail ?? `HTTP ${i.status}`);
	}
	return i.json();
}
//#endregion
//#region ../../packages/core/src/control-protocol.ts
var ba = 1048576, xa = /^[A-Za-z0-9_-]{1,128}$/, Sa = class extends Error {
	name = "ControlProtocolError";
}, Ca = new TextEncoder();
function wa(e) {
	return Ca.encode(e).length;
}
//#endregion
//#region ../../packages/core/src/consts.ts
var Ta = /^[\p{L}\p{N}][\p{L}\p{N}._-]{0,63}$/u, Ea = 4e3, Da = 4e3, Oa = 1e3, ka = 16384, Aa = Math.ceil(ka / 3) * 4, ja = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, Ma = /^lc_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, Na = /^[0-9a-f]{64}$/, Pa = /^p1_[0-9a-f]{64}$/, Fa = [
	"CURATION_CONFLICT",
	"CAPTURE_EXISTS",
	"SOURCE_CONFLICT",
	"SCOPE_CONFLICT",
	"INSTALLATION_MISMATCH",
	"UNSUPPORTED_SCHEMA",
	"STORAGE_UNAVAILABLE",
	"STORAGE_BUSY",
	"SENSITIVE_CONTENT",
	"PURGED",
	"INVALID_INPUT"
], Ia = {
	CURATION_CONFLICT: "curation revision conflict",
	CAPTURE_EXISTS: "capture already exists",
	SOURCE_CONFLICT: "lesson source conflict",
	SCOPE_CONFLICT: "lesson scope conflict",
	INSTALLATION_MISMATCH: "different SIL installation",
	UNSUPPORTED_SCHEMA: "unsupported curation schema version",
	STORAGE_UNAVAILABLE: "curation storage unavailable",
	STORAGE_BUSY: "curation storage busy",
	SENSITIVE_CONTENT: "possible secret in curation field",
	PURGED: "lesson curation was purged",
	INVALID_INPUT: "invalid curation input"
}, La = class extends Error {
	code;
	name = "CurationError";
	fields;
	constructor(e, t = []) {
		super(t.length > 0 ? `${Ia[e]}: ${t.join(", ")}` : Ia[e]), this.code = e, this.fields = [...t];
	}
};
function Ra(e) {
	let t = 0;
	for (let n = 0; n < e.length; n++) {
		let r = e.charCodeAt(n);
		r < 128 ? t += 1 : r < 2048 ? t += 2 : r >= 55296 && r <= 56319 && n + 1 < e.length && za(e.charCodeAt(n + 1)) ? (t += 4, n++) : t += 3;
	}
	return t;
}
function za(e) {
	return e >= 56320 && e <= 57343;
}
function Ba(e) {
	for (let t = 0; t < e.length; t++) {
		let n = e.charCodeAt(t);
		if (n >= 55296 && n <= 56319) {
			if (t + 1 < e.length && za(e.charCodeAt(t + 1))) t++;
			else return !1;
		} else if (za(n)) return !1;
	}
	return !0;
}
function Va(e) {
	return e.trim().length > 0;
}
function Ha(e) {
	let t = [];
	return (typeof e.world != "string" || !Ta.test(e.world)) && t.push("world"), e.kind === "capture" ? (typeof e.id != "string" || !ja.test(e.id)) && t.push("id") : e.kind === "inbox" ? typeof e.id != "string" && t.push("id") : t.push("kind"), t;
}
var Ua = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
function Wa(e) {
	let t = [];
	for (let n = 0; n < e.length; n++) {
		let r = e.charCodeAt(n);
		r >= 55296 && r <= 56319 && n + 1 < e.length && za(e.charCodeAt(n + 1)) ? (r = 65536 + (r - 55296 << 10) + (e.charCodeAt(n + 1) - 56320), n++) : r >= 55296 && r <= 57343 && (r = 65533), r < 128 ? t.push(r) : r < 2048 ? t.push(192 | r >> 6, 128 | r & 63) : r < 65536 ? t.push(224 | r >> 12, 128 | r >> 6 & 63, 128 | r & 63) : t.push(240 | r >> 18, 128 | r >> 12 & 63, 128 | r >> 6 & 63, 128 | r & 63);
	}
	return t;
}
function Ga(e) {
	let t = "", n = 0;
	for (; n < e.length;) {
		let r = e[n], i, a, o;
		if (r < 128) {
			t += String.fromCharCode(r), n++;
			continue;
		}
		if (r >= 194 && r <= 223) [i, a, o] = [
			r & 31,
			1,
			128
		];
		else if (r >= 224 && r <= 239) [i, a, o] = [
			r & 15,
			2,
			2048
		];
		else if (r >= 240 && r <= 244) [i, a, o] = [
			r & 7,
			3,
			65536
		];
		else return null;
		for (let t = 1; t <= a; t++) {
			let r = e[n + t];
			if (r === void 0 || (r & 192) != 128) return null;
			i = i << 6 | r & 63;
		}
		if (i < o || i > 1114111 || i >= 55296 && i <= 57343) return null;
		t += String.fromCodePoint(i), n += a + 1;
	}
	return t;
}
function Ka(e) {
	let t = "";
	for (let n = 0; n < e.length; n += 3) {
		let r = e[n], i = e[n + 1], a = e[n + 2];
		t += Ua[r >> 2], t += Ua[(r & 3) << 4 | (i ?? 0) >> 4], i !== void 0 && (t += Ua[(i & 15) << 2 | (a ?? 0) >> 6]), a !== void 0 && (t += Ua[a & 63]);
	}
	return t;
}
function qa(e) {
	if (e.length % 4 == 1) return null;
	let t = [], n = 0, r = 0;
	for (let i of e) {
		let e = Ua.indexOf(i);
		if (e < 0) return null;
		n = n << 6 | e, r += 6, r >= 8 && (r -= 8, t.push(n >> r & 255));
	}
	return t;
}
function Ja(e) {
	if (Ha(e).length > 0) throw new La("INVALID_INPUT", ["key"]);
	let t = Wa(JSON.stringify([
		e.world,
		e.kind,
		e.id
	]));
	if (t.length > 16384) throw new La("INVALID_INPUT", ["key"]);
	return Ka(t);
}
function Ya(e) {
	let t = () => new La("INVALID_INPUT", ["key"]);
	if (typeof e != "string" || e.length === 0 || e.length > Aa) throw t();
	let n = qa(e);
	if (n === null || n.length > 16384) throw t();
	let r = Ga(n);
	if (r === null) throw t();
	let i;
	try {
		i = JSON.parse(r);
	} catch {
		throw t();
	}
	if (!Array.isArray(i) || i.length !== 3 || !i.every((e) => typeof e == "string")) throw t();
	let [a, o, s] = i;
	if (o !== "capture" && o !== "inbox") throw t();
	let c = {
		world: a,
		kind: o,
		id: s
	};
	if (Ha(c).length > 0 || Ja(c) !== e) throw t();
	return c;
}
//#endregion
//#region ../../packages/core/src/control-mutation.ts
var Xa = ka, Za = /* @__PURE__ */ new Set([
	"OpNotAllowed",
	"InvalidArgs",
	"UNSUPPORTED_OPERATION",
	"INVALID_INPUT",
	"SENSITIVE_CONTENT",
	"INSTALLATION_MISMATCH",
	"UNSUPPORTED_SCHEMA",
	"CURATION_CONFLICT",
	"CAPTURE_EXISTS",
	"SCOPE_CONFLICT",
	"SOURCE_CONFLICT",
	"PURGED",
	"STORAGE_BUSY"
]), Qa = /* @__PURE__ */ new Set(["CURATION_CONFLICT", "CAPTURE_EXISTS"]);
Object.freeze({
	code: "OUTCOME_UNKNOWN",
	message: "mutation outcome unknown: look up its receipt by request id",
	retryable: !1
});
function $a(e) {
	throw new Sa(e);
}
function eo(e) {
	if (typeof e != "object" || !e || Array.isArray(e)) return !1;
	let t = Object.getPrototypeOf(e);
	return t === Object.prototype || t === null;
}
function to(e, t, n, r) {
	for (let i of Object.keys(e)) !t.includes(i) && !n.includes(i) && $a(`${r}: unexpected key`);
	for (let n of t) Object.hasOwn(e, n) || $a(`${r}: missing ${n}`);
}
function no(e, t) {
	return Object.keys(e).length === t.length && t.every((t) => Object.hasOwn(e, t));
}
function ro(e, t) {
	try {
		return JSON.parse(e);
	} catch {
		return $a(`${t}: invalid JSON`);
	}
}
function io(e) {
	eo(e) || $a("request: must be a JSON object"), to(e, [
		"version",
		"requestId",
		"mutation"
	], [], "request"), e.version !== 1 && $a("request: unsupported version");
	let t = e.requestId;
	(typeof t != "string" || !xa.test(t)) && $a("request: invalid requestId");
	let n = e.mutation;
	eo(n) || $a("mutation: must be an object"), to(n, [
		"op",
		"args",
		"confirmed"
	], ["expectedState"], "mutation");
	let { op: r, args: i, confirmed: a } = n;
	typeof r != "string" && $a("mutation: op must be a string"), eo(i) || $a("mutation: args must be an object"), typeof a != "boolean" && $a("mutation: confirmed must be a boolean");
	let o = {
		op: r,
		args: i,
		confirmed: a
	};
	if (Object.hasOwn(n, "expectedState")) {
		let e = n.expectedState;
		typeof e != "string" && $a("mutation: expectedState must be a string"), o.expectedState = e;
	}
	return {
		version: 1,
		requestId: t,
		mutation: o
	};
}
function ao(e) {
	let t = JSON.stringify(io(e));
	return wa(t) > Xa && $a(`request: too large (over ${Xa} bytes)`), t;
}
function oo(e) {
	return typeof e.code == "string" && Za.has(e.code) ? "refused" : "unknown";
}
function so(e) {
	return typeof e == "string" && e.length > 0 && e.length <= 64;
}
function co(e) {
	return typeof e == "number" && Number.isSafeInteger(e) && e >= 0;
}
function lo(e, t) {
	eo(e) || $a(`${t}: must be an object`), to(e, [
		"world",
		"kind",
		"id"
	], [], t);
	let n = {
		world: e.world,
		kind: e.kind,
		id: e.id
	};
	return Ha(n).length > 0 && $a(`${t}: invalid key`), n;
}
function uo(e, t) {
	let n = "receipt";
	eo(e) || $a(`${n}: must be an object`), to(e, [
		"requestId",
		"payloadHash",
		"state",
		"result",
		"error",
		"startedAt",
		"finishedAt"
	], [], n), e.requestId !== t && $a(`${n}: requestId does not match`);
	let { startedAt: r, finishedAt: i } = e;
	if ((!so(r) || !so(i)) && $a(`${n}: invalid timestamps`), e.error !== null && $a(`${n}: error must be null`), e.state === "purged") return (e.payloadHash !== null || e.result !== null) && $a(`${n}: a purged receipt carries no data`), {
		requestId: t,
		state: "purged",
		payloadHash: null,
		result: null,
		error: null,
		startedAt: r,
		finishedAt: i
	};
	e.state !== "completed" && $a(`${n}: unsupported curation state`);
	let a = e.payloadHash;
	(typeof a != "string" || !Na.test(a)) && $a(`${n}: invalid payloadHash`);
	let o = e.result;
	eo(o) || $a(`${n}: result must be an object`), to(o, [
		"key",
		"revision",
		"changed"
	], [], `${n}.result`);
	let s = lo(o.key, `${n}.result.key`), c = o.revision, l = o.changed;
	return co(c) || $a(`${n}: invalid revision`), typeof l != "boolean" && $a(`${n}: invalid changed`), {
		requestId: t,
		payloadHash: a,
		state: "completed",
		result: {
			key: s,
			revision: c,
			changed: l
		},
		error: null,
		startedAt: r,
		finishedAt: i
	};
}
function fo(e) {
	eo(e) || $a("error: must be an object"), to(e, [
		"code",
		"message",
		"retryable"
	], [], "error");
	let { code: t, message: n, retryable: r } = e;
	return (typeof t != "string" || t.length === 0 || t.length > 64) && $a("error: invalid code"), typeof n != "string" && $a("error: invalid message"), typeof r != "boolean" && $a("error: invalid retryable"), {
		code: t,
		message: n,
		retryable: r
	};
}
function po(e, t) {
	wa(e) > 1048576 && $a(`response: too large (over ${ba} bytes)`), xa.test(t) || $a("response: invalid request id");
	let n = ro(e, "response");
	eo(n) || $a("response: must be a JSON object");
	let r = no(n, [
		"version",
		"requestId",
		"receipt",
		"store"
	]), i = no(n, [
		"version",
		"requestId",
		"error",
		"conflict"
	]);
	if (!r && !i && $a("response: not a success or failure envelope"), n.version !== 1 && $a("response: unsupported version"), n.requestId !== t && $a("response: requestId does not match the request"), r) {
		Ma.test(t) || $a("response: success for a non-curation request");
		let e = uo(n.receipt, t), r = n.store;
		eo(r) || $a("store: must be an object"), to(r, ["locationId", "installationId"], [], "store");
		let { locationId: i, installationId: a } = r;
		return (typeof i != "string" || !Na.test(i)) && $a("store: invalid locationId"), (typeof a != "string" || !ja.test(a)) && $a("store: invalid installationId"), {
			version: 1,
			requestId: t,
			receipt: e,
			store: {
				locationId: i,
				installationId: a
			}
		};
	}
	let a = fo(n.error), o = n.conflict, s = null;
	return o !== null && (Qa.has(a.code) || $a("response: conflict only with a revision conflict"), eo(o) || $a("conflict: must be an object"), to(o, ["revision"], [], "conflict"), co(o.revision) || $a("conflict: invalid revision"), s = { revision: o.revision }), {
		version: 1,
		requestId: t,
		error: a,
		conflict: s
	};
}
//#endregion
//#region ../../packages/core/src/curation-client.ts
var mo = (e) => `${e.kind}:${e.id}`, ho = (e) => e.kind === "project" ? e.id : e.kind;
function go(e) {
	return e === "world" || e === "unresolved" ? { kind: e } : typeof e == "string" && Pa.test(e) ? {
		kind: "project",
		id: e
	} : null;
}
function _o(e) {
	let t = {
		world: e.world,
		project: ho(e.project),
		binding: mo(e.binding),
		collection: e.collection
	};
	return e.important !== void 0 && (t.important = e.important ? "true" : "false"), e.search !== void 0 && e.search !== "" && (t.search = e.search), e.cursor !== void 0 && (t.cursor = e.cursor), e.limit !== void 0 && (t.limit = String(e.limit)), t;
}
var vo = class extends Error {
	code;
	status;
	name = "CurationReadError";
	constructor(e, t) {
		super(`curation read failed: ${e}`), this.code = e, this.status = t;
	}
}, yo = () => {
	throw new vo("MALFORMED", null);
};
function bo(e) {
	return typeof e != "object" || !e || Array.isArray(e) ? yo() : e;
}
function xo(e, t) {
	let n = bo(e);
	return (Object.keys(n).length !== t.length || !t.every((e) => Object.hasOwn(n, e))) && yo(), n;
}
var So = (e) => typeof e == "string" ? e : yo(), Co = (e) => e === null ? null : So(e), wo = (e) => typeof e == "boolean" ? e : yo(), To = (e) => typeof e == "number" && Number.isSafeInteger(e) && e >= 0 ? e : yo(), Eo = (e) => e === null ? null : Na.test(So(e)) ? e : yo();
function Do(e, t) {
	return Array.isArray(e) ? e.map(t) : yo();
}
function Oo(e) {
	let t = xo(e, [
		"world",
		"kind",
		"id"
	]), n = {
		world: So(t.world),
		kind: So(t.kind),
		id: So(t.id)
	};
	return Ha(n).length > 0 && yo(), n;
}
function ko(e) {
	let t = xo(e, ["world", "project"]), n = bo(t.project), r;
	if (n.kind === "project") {
		xo(n, ["kind", "id"]);
		let e = So(n.id);
		Pa.test(e) || yo(), r = {
			kind: "project",
			id: e
		};
	} else if (n.kind === "world" || n.kind === "unresolved") xo(n, ["kind"]), r = { kind: n.kind };
	else return yo();
	return {
		world: So(t.world),
		project: r
	};
}
var Ao = [
	"kind",
	"quote",
	"reference",
	"quoteRedacted",
	"captureSessionId",
	"sourceConversationId",
	"sourceRowId",
	"sourceAgentId"
];
function jo(e) {
	let t = xo(e, Ao);
	return t.kind !== "explicit_quote" && t.kind !== "native_selection" && yo(), {
		kind: t.kind,
		quote: Co(t.quote),
		reference: Co(t.reference),
		quoteRedacted: wo(t.quoteRedacted),
		captureSessionId: Co(t.captureSessionId),
		sourceConversationId: Co(t.sourceConversationId),
		sourceRowId: Co(t.sourceRowId),
		sourceAgentId: Co(t.sourceAgentId)
	};
}
var Mo = [
	"saved",
	"queued",
	"archived",
	"missing",
	"changed",
	"conflict",
	"invalid",
	"purged"
], No = [
	"key",
	"scope",
	"revision",
	"important",
	"effectiveText",
	"originalText",
	"source",
	"sourceStatus",
	"sourceDigest",
	"baselineDigest",
	"relatedPattern",
	"created",
	"updated"
];
function Po(e) {
	let t = xo(e, No), n = Oo(t.key), r = ko(t.scope);
	r.world !== n.world && yo();
	let i = So(t.sourceStatus);
	return Mo.includes(i) || yo(), {
		key: n,
		scope: r,
		revision: To(t.revision),
		important: wo(t.important),
		effectiveText: Co(t.effectiveText),
		originalText: Co(t.originalText),
		source: t.source === null ? null : jo(t.source),
		sourceStatus: i,
		sourceDigest: Eo(t.sourceDigest),
		baselineDigest: Eo(t.baselineDigest),
		relatedPattern: Co(t.relatedPattern),
		created: So(t.created),
		updated: So(t.updated)
	};
}
function Fo(e) {
	let t = bo(e);
	if (t.kind === "purged") return xo(t, ["kind"]) && { kind: "purged" };
	if (t.kind === "capture") return xo(t, ["kind", "source"]), {
		kind: "capture",
		source: jo(t.source)
	};
	if (t.kind !== "existing_lesson") return yo();
	if (t.state === "available") {
		xo(t, [
			"kind",
			"state",
			"location",
			"digest",
			"reflectionId",
			"repo",
			"pattern",
			"created"
		]);
		let e = So(t.location);
		return [
			"active",
			"archive",
			"both"
		].includes(e) || yo(), {
			kind: "existing_lesson",
			state: "available",
			location: e,
			digest: So(t.digest),
			reflectionId: Co(t.reflectionId),
			repo: Co(t.repo),
			pattern: So(t.pattern),
			created: So(t.created)
		};
	}
	return t.state === "conflict" ? (xo(t, [
		"kind",
		"state",
		"copies"
	]), {
		kind: "existing_lesson",
		state: "conflict",
		copies: Do(t.copies, (e) => {
			let t = xo(e, [
				"location",
				"digest",
				"reflectionId",
				"repo",
				"pattern",
				"created",
				"text"
			]), n = So(t.location);
			return n !== "active" && n !== "archive" && yo(), {
				location: n,
				digest: So(t.digest),
				reflectionId: Co(t.reflectionId),
				repo: Co(t.repo),
				pattern: So(t.pattern),
				created: So(t.created),
				text: So(t.text)
			};
		})
	}) : t.state === "unavailable" ? (xo(t, [
		"kind",
		"state",
		"problem",
		"retainedDigest"
	]), {
		kind: "existing_lesson",
		state: "unavailable",
		problem: So(t.problem),
		retainedDigest: Co(t.retainedDigest)
	}) : yo();
}
function Io(e) {
	let t = xo(e, [
		"lesson",
		"provenance",
		"diagnostics"
	]), n = Do(t.diagnostics, (e) => {
		let t = bo(e);
		return So(t.code), t;
	});
	return {
		lesson: Po(t.lesson),
		provenance: Fo(t.provenance),
		diagnostics: n
	};
}
function Lo(e) {
	let t = bo(e);
	if (t.state === "ready") {
		let e = xo(bo(t.binding), ["kind", "id"]);
		return (e.kind !== "installation" || !ja.test(So(e.id))) && yo(), {
			state: "ready",
			installationId: e.id
		};
	}
	if (t.state === "uninitialized") {
		let e = xo(bo(t.binding), ["kind", "id"]);
		return (e.kind !== "location" || !Na.test(So(e.id))) && yo(), {
			state: "uninitialized",
			locationId: e.id
		};
	}
	return t.state === "error" ? {
		state: "error",
		code: So(t.code)
	} : yo();
}
function Ro(e, t) {
	let n = xo(e, ["store", "value"]), r = xo(n.store, ["locationId", "installationId"]), i = So(r.locationId), a = Co(r.installationId);
	return (!Na.test(i) || a !== null && !ja.test(a)) && yo(), {
		store: {
			locationId: i,
			installationId: a
		},
		value: t(n.value)
	};
}
function zo(e, t, n) {
	let r = Ro(e, (e) => e === null ? null : ko(e));
	if (r.store.installationId !== t) throw new vo("INSTALLATION_MISMATCH", null);
	return r.value !== null && r.value.world !== n.world && yo(), r;
}
function Bo(e) {
	let t = xo(e, [
		"items",
		"nextCursor",
		"total",
		"sourceProblems",
		"sourceProblemsTotal"
	]);
	return {
		items: Do(t.items, Po),
		nextCursor: Co(t.nextCursor),
		total: To(t.total),
		sourceProblems: Do(t.sourceProblems, (e) => {
			let t = xo(e, [
				"location",
				"file",
				"problem"
			]);
			return {
				location: So(t.location),
				file: So(t.file),
				problem: So(t.problem)
			};
		}),
		sourceProblemsTotal: To(t.sourceProblemsTotal)
	};
}
var Vo = [
	"capture",
	"edit",
	"important",
	"acknowledge-source",
	"purge"
];
function Ho(e) {
	let t = xo(e, [
		"items",
		"nextCursor",
		"total"
	]);
	return {
		items: Do(t.items, (e) => {
			let t = xo(e, [
				"revision",
				"kind",
				"at",
				"text",
				"important",
				"oldSourceDigest",
				"newSourceDigest"
			]), n = So(t.kind);
			return Vo.includes(n) || yo(), {
				revision: To(t.revision),
				kind: n,
				at: So(t.at),
				text: Co(t.text),
				important: t.important === null ? null : wo(t.important),
				oldSourceDigest: Eo(t.oldSourceDigest),
				newSourceDigest: Eo(t.newSourceDigest)
			};
		}),
		nextCursor: Co(t.nextCursor),
		total: To(t.total)
	};
}
function Uo(e) {
	return Do(e, (e) => {
		let t = xo(e, [
			"scope",
			"label",
			"root",
			"available",
			"origins"
		]);
		return {
			scope: ko(t.scope),
			label: So(t.label),
			root: Co(t.root),
			available: wo(t.available),
			origins: Do(t.origins, (e) => So(e))
		};
	});
}
function Wo(e, t) {
	let n = bo(e);
	return n.requestId !== t && yo(), n.state === "unknown" ? {
		state: "unknown",
		requestId: t
	} : n.state === "purged" ? (xo(n, [
		"state",
		"requestId",
		"key",
		"startedAt",
		"finishedAt"
	]), {
		state: "purged",
		requestId: t,
		key: Oo(n.key),
		startedAt: So(n.startedAt),
		finishedAt: So(n.finishedAt)
	}) : n.state === "committed" ? (xo(n, [
		"state",
		"requestId",
		"payloadHash",
		"key",
		"revision",
		"changed",
		"startedAt",
		"finishedAt"
	]), {
		state: "committed",
		requestId: t,
		payloadHash: So(n.payloadHash),
		key: Oo(n.key),
		revision: To(n.revision),
		changed: wo(n.changed),
		startedAt: So(n.startedAt),
		finishedAt: So(n.finishedAt)
	}) : yo();
}
function Go(e, t, n) {
	return n.key.world === t.world && n.key.kind === t.kind && n.key.id === t.id && n.revision >= e;
}
//#endregion
//#region ../../packages/core/src/lesson-curation-wire.ts
var Ko = Object.freeze({
	"lessons.capture": "capture",
	"lessons.edit": "edit",
	"lessons.setImportant": "important",
	"lessons.acknowledgeSource": "acknowledge-source",
	"lessons.purge": "purge"
}), qo = Object.freeze(Object.fromEntries(Object.entries(Ko).map(([e, t]) => [t, e])));
function Jo(e) {
	return typeof e == "string" && Object.hasOwn(qo, e) ? qo[e] : void 0;
}
function Yo(e) {
	return typeof e != "object" || !e ? !1 : e.kind === "installation" ? typeof e.id == "string" && ja.test(e.id) : e.kind === "uninitialized" && typeof e.locationId == "string" && Na.test(e.locationId);
}
function Xo(e, t) {
	let n = e.scope?.project;
	if (e.change.kind !== "capture" || n?.kind !== "project") {
		if (t !== null) throw new La("INVALID_INPUT", ["project"]);
		return null;
	}
	if (t === null || t.world !== e.scope.world || t.projectId !== n.id || typeof t.root != "string" || t.root.length === 0) throw new La("INVALID_INPUT", ["project"]);
	return t.root;
}
function Zo(e, t) {
	let { mutation: n, precondition: r } = e;
	if (typeof n?.requestId != "string" || !Ma.test(n.requestId)) throw new La("INVALID_INPUT", ["requestId"]);
	if (!Yo(r)) throw new La("INVALID_INPUT", ["precondition"]);
	let i = n.change, a = Jo(i?.kind);
	if (a === void 0) throw new La("INVALID_INPUT", ["change.kind"]);
	if (a === "lessons.purge" && i?.confirmed !== !0) throw new La("INVALID_INPUT", ["change.confirmed"]);
	let o = {
		v: 1,
		mutation: n,
		precondition: r,
		projectRoot: Xo(n, t)
	};
	return {
		version: 1,
		requestId: n.requestId,
		mutation: {
			op: a,
			args: o,
			confirmed: a === "lessons.purge"
		}
	};
}
function Qo(e, t) {
	return ao(Zo(e, t));
}
//#endregion
//#region src/lib/uuid.ts
function $o(e = globalThis.crypto) {
	if (typeof e.randomUUID == "function") return e.randomUUID();
	let t = e.getRandomValues(/* @__PURE__ */ new Uint8Array(16));
	t[6] = t[6] & 15 | 64, t[8] = t[8] & 63 | 128;
	let n = Array.from(t, (e) => e.toString(16).padStart(2, "0")).join("");
	return `${n.slice(0, 8)}-${n.slice(8, 12)}-${n.slice(12, 16)}-${n.slice(16, 20)}-${n.slice(20)}`;
}
//#endregion
//#region src/lib/curated-lessons.ts
var es = 1e4, ts = 1e4, ns = "/artifacts/lesson/";
function rs(e, t) {
	return `#${ns}${e}/${Ja(t)}`;
}
function is(e) {
	let t = e.replace(/^#/, "");
	if (!t.startsWith(ns)) return t === ns.slice(0, -1) ? { kind: "invalid" } : { kind: "none" };
	let n = t.slice(18).split("/");
	if (n.length !== 2) return { kind: "invalid" };
	let [r, i] = n;
	if (!ja.test(r)) return { kind: "invalid" };
	try {
		return {
			kind: "record",
			installationId: r,
			key: Ya(i)
		};
	} catch {
		return { kind: "invalid" };
	}
}
var as = (e) => `api/${e.replace(/\./g, "/")}`;
async function os(e, t, n, r) {
	let i = new URL(as(e), r.base);
	for (let [e, n] of Object.entries(t)) i.searchParams.set(e, n);
	let a;
	try {
		a = await r.fetch(i.toString(), { headers: r.headers });
	} catch {
		throw new vo("TRANSPORT", null);
	}
	let o;
	try {
		o = await a.json();
	} catch {
		throw new vo(a.ok ? "MALFORMED" : `HTTP_${a.status}`, a.status);
	}
	if (!a.ok) throw new vo(typeof o?.code == "string" ? o.code : `HTTP_${a.status}`, a.status);
	return n(o);
}
async function ss(e, t, n) {
	ta("POST");
	let r = e.mutation.requestId, i, a;
	try {
		i = Qo(e, t), a = Jo(e.mutation.change.kind);
	} catch (e) {
		return e instanceof La ? {
			completion: {
				kind: "refused",
				code: e.code,
				fields: [...e.fields]
			},
			conflictRevision: null
		} : {
			completion: {
				kind: "refused",
				code: "INVALID_INPUT",
				fields: ["$"]
			},
			conflictRevision: null
		};
	}
	if (a === void 0) return {
		completion: {
			kind: "refused",
			code: "INVALID_INPUT",
			fields: ["change.kind"]
		},
		conflictRevision: null
	};
	let o = new AbortController(), s = setTimeout(() => o.abort(), n.timeoutMs), c = {
		completion: { kind: "unknown" },
		conflictRevision: null
	};
	try {
		let e = po(await (await n.fetch(as(a), {
			method: "POST",
			headers: {
				...n.headers,
				"Content-Type": "application/json"
			},
			body: i,
			signal: o.signal
		})).text(), r);
		return "receipt" in e ? {
			completion: {
				kind: "success",
				store: { ...e.store },
				receipt: e.receipt
			},
			conflictRevision: null
		} : oo(e.error) === "refused" ? {
			completion: {
				kind: "refused",
				code: e.error.code,
				fields: []
			},
			conflictRevision: e.conflict?.revision ?? null
		} : c;
	} catch {
		return c;
	} finally {
		clearTimeout(s);
	}
}
var cs = () => `lc_${$o()}`, ls = (e) => `sil-curation-editor:v2:${e}`, us = (e) => `sil-curation-project:v1:${e}`;
function ds(e, t) {
	let n = e.getItem(ls(t));
	if (n === null) return null;
	try {
		let e = JSON.parse(n);
		return typeof e?.owner == "string" ? e.owner : null;
	} catch {
		return null;
	}
}
function fs(e, t, n, r) {
	try {
		let i = e(), a = ds(i, t);
		return a !== null && a !== n ? "not-owner" : (i.setItem(ls(t), JSON.stringify({
			owner: n,
			snapshot: r
		})), "written");
	} catch {
		return "failed";
	}
}
function ps(e, t, n, r) {
	try {
		return e().setItem(ls(t), JSON.stringify({
			owner: n,
			snapshot: r
		})), "written";
	} catch {
		return "failed";
	}
}
function ms(e, t) {
	try {
		let n = e(), r = n.getItem(ls(t));
		if (r === null) return null;
		try {
			let e = JSON.parse(r);
			if (typeof e != "object" || !e || !Object.hasOwn(e, "snapshot")) throw Error("shape");
			return e.snapshot;
		} catch {
			return n.removeItem(ls(t)), null;
		}
	} catch {
		return null;
	}
}
function hs(e, t) {
	try {
		e().removeItem(ls(t));
	} catch {}
}
function gs(e, t, n, r) {
	try {
		return e().setItem(us(t), JSON.stringify({
			installationId: n,
			project: ho(r)
		})), !0;
	} catch {
		return !1;
	}
}
function _s(e, t, n) {
	try {
		let r = e().getItem(us(t));
		if (r === null) return null;
		let i = JSON.parse(r);
		return typeof i != "object" || !i || i.installationId !== n ? null : go(i.project);
	} catch {
		return null;
	}
}
function vs() {
	let e = null, t = 0;
	return {
		register(n) {
			let r = Object.freeze({ id: ++t });
			return e = {
				owner: r,
				guard: n
			}, r;
		},
		unregister(t) {
			e?.owner === t && (e = null);
		},
		request(t) {
			(e === null || e.guard(t)) && t();
		}
	};
}
//#endregion
//#region src/lib/state.svelte.ts
var ys = vs(), Q = Xt({
	world: "default",
	worldNames: [],
	statusSeq: 0,
	openReviewPattern: null
}), bs = Xt({ current: null }), xs = null;
function $(e, t = "error") {
	bs.current = {
		message: e,
		kind: t
	}, xs && clearTimeout(xs), xs = setTimeout(() => {
		bs.current = null;
	}, 6e3);
}
//#endregion
//#region src/lib/theme.ts
var Ss = "sil.theme", Cs = [
	"light",
	"dark",
	"system"
];
function ws(e) {
	return Cs.find((t) => t === e) ?? "system";
}
function Ts(e, t) {
	return e === "system" ? t ? "dark" : "light" : e;
}
var Es = "(prefers-color-scheme: dark)";
function Ds() {
	try {
		return ws(localStorage.getItem(Ss));
	} catch {
		return "system";
	}
}
function Os(e) {
	oa.themeRoot().dataset.theme = Ts(e, matchMedia(Es).matches);
}
function ks(e) {
	Os(e);
	try {
		localStorage.setItem(Ss, e);
	} catch {}
}
function As(e) {
	let t = matchMedia(Es);
	return t.addEventListener("change", e), () => t.removeEventListener("change", e);
}
//#endregion
//#region src/lib/overview.ts
function js(e) {
	return e.filter((e) => e.action === "escalate").length;
}
function Ms(e, t) {
	return t === null ? e > 0 ? `${e} staged, escalations unknown` : "Escalations unknown" : t === 0 ? e > 0 ? "Your gate, nothing moves without you" : "Nothing needs you" : e > 0 ? `${e} staged, ${t} escalated` : `${t} escalated`;
}
function Ns() {
	return "#/review";
}
function Ps(e, t) {
	return (/* @__PURE__ */ new Set([...e, ...t])).size;
}
function Fs(e, t) {
	return e === null ? null : t === null ? e.length : Ps(e, t);
}
function Is(e) {
	return e === null ? "Threshold unknown" : e === 1 ? "Seen once or more" : `Seen ${e} times or more`;
}
function Ls(e, t) {
	return e === null ? `Last ${t} in this world` : e > t ? `Showing the last ${t} of ${e}` : e === 1 ? "The only one in this world" : `All ${e} in this world`;
}
//#endregion
//#region src/lib/loop.ts
function Rs(e, t) {
	if (t === null) return !1;
	if (e === null) return !0;
	let n = Date.parse(e), r = Date.parse(t);
	return Number.isNaN(n) || Number.isNaN(r) ? e !== t : r > n;
}
function zs(e, t) {
	return e && t > 0 ? "No run recorded for this world yet." : "The worker has not run yet.";
}
function Bs(e) {
	return e ? "config.yaml is read only here. The pattern aliases for this world can still be edited." : "Edit config.yaml and the pattern aliases for this world.";
}
//#endregion
//#region src/lib/poll.ts
var Vs = {
	busy: !1,
	queuedForce: !1
};
function Hs(e, t) {
	return e.busy ? {
		run: !1,
		next: {
			busy: !0,
			queuedForce: e.queuedForce || t
		}
	} : {
		run: !0,
		next: {
			busy: !0,
			queuedForce: !1
		}
	};
}
function Us(e) {
	return {
		rerun: e.queuedForce,
		next: {
			busy: !1,
			queuedForce: !1
		}
	};
}
//#endregion
//#region src/components/Icon.svelte
var Ws = {
	overview: "<rect width=\"7\" height=\"9\" x=\"3\" y=\"3\" rx=\"1\"/><rect width=\"7\" height=\"5\" x=\"14\" y=\"3\" rx=\"1\"/><rect width=\"7\" height=\"9\" x=\"14\" y=\"12\" rx=\"1\"/><rect width=\"7\" height=\"5\" x=\"3\" y=\"16\" rx=\"1\"/>",
	queue: "<polyline points=\"22 12 16 12 14 15 10 15 8 12 2 12\"/><path d=\"M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z\"/>",
	reflections: "<path d=\"M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5\"/><path d=\"M9 18h6\"/><path d=\"M10 22h4\"/>",
	logs: "<path d=\"M15 12h-5\"/><path d=\"M15 8h-5\"/><path d=\"M19 17V5a2 2 0 0 0-2-2H4\"/><path d=\"M8 21h12a2 2 0 0 0 2-2v-1a1 1 0 0 0-1-1H11a1 1 0 0 0-1 1v1a2 2 0 1 1-4 0V5a2 2 0 1 0-4 0v2a1 1 0 0 0 1 1h3\"/>",
	review: "<circle cx=\"18\" cy=\"18\" r=\"3\"/><circle cx=\"6\" cy=\"6\" r=\"3\"/><path d=\"M13 6h3a2 2 0 0 1 2 2v7\"/><line x1=\"6\" x2=\"6\" y1=\"9\" y2=\"21\"/>",
	artifacts: "<path d=\"M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z\"/><path d=\"M12 22V12\"/><polyline points=\"3.29 7 12 12 20.71 7\"/><path d=\"m7.5 4.27 9 5.15\"/>",
	loop: "<path d=\"m17 2 4 4-4 4\"/><path d=\"M3 11v-1a4 4 0 0 1 4-4h14\"/><path d=\"m7 22-4-4 4-4\"/><path d=\"M21 13v1a4 4 0 0 1-4 4H3\"/>",
	models: "<path d=\"M12 20v2\"/><path d=\"M12 2v2\"/><path d=\"M17 20v2\"/><path d=\"M17 2v2\"/><path d=\"M2 12h2\"/><path d=\"M2 17h2\"/><path d=\"M2 7h2\"/><path d=\"M20 12h2\"/><path d=\"M20 17h2\"/><path d=\"M20 7h2\"/><path d=\"M7 20v2\"/><path d=\"M7 2v2\"/><rect x=\"4\" y=\"4\" width=\"16\" height=\"16\" rx=\"2\"/><rect x=\"8\" y=\"8\" width=\"8\" height=\"8\" rx=\"1\"/>",
	worlds: "<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20\"/><path d=\"M2 12h20\"/>",
	menu: "<path d=\"M4 5h16\"/><path d=\"M4 12h16\"/><path d=\"M4 19h16\"/>",
	light: "<circle cx=\"12\" cy=\"12\" r=\"4\"/><path d=\"M12 2v2\"/><path d=\"M12 20v2\"/><path d=\"m4.93 4.93 1.41 1.41\"/><path d=\"m17.66 17.66 1.41 1.41\"/><path d=\"M2 12h2\"/><path d=\"M20 12h2\"/><path d=\"m6.34 17.66-1.41 1.41\"/><path d=\"m19.07 4.93-1.41 1.41\"/>",
	dark: "<path d=\"M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401\"/>",
	system: "<rect width=\"20\" height=\"14\" x=\"2\" y=\"3\" rx=\"2\"/><line x1=\"8\" x2=\"16\" y1=\"21\" y2=\"21\"/><line x1=\"12\" x2=\"12\" y1=\"17\" y2=\"21\"/>",
	reload: "<path d=\"M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8\"/><path d=\"M21 3v5h-5\"/>"
}, Gs = /* @__PURE__ */ Nr("<svg class=\"icon\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"></svg>");
function Ks(e, t) {
	let n = X(t, "size", 3, 16);
	var r = Gs();
	ii(r, () => Ws[t.name], !0), j(r), B(() => {
		Y(r, "width", n()), Y(r, "height", n());
	}), W(e, r);
}
//#endregion
//#region src/components/Toast.svelte
var qs = /* @__PURE__ */ U("<div id=\"toast\"> </div>");
function Js(e, t) {
	We(t, !0);
	let n = /* @__PURE__ */ M(() => bs.current ? `toast ${bs.current.kind} show` : "toast");
	var r = qs(), i = R(r, !0);
	B(() => {
		J(r, 1, di(V(n))), G(i, bs.current?.message ?? "");
	}), W(e, r), Ge();
}
//#endregion
//#region src/lib/format.ts
var Ys = 6e4, Xs = 60 * Ys, Zs = 24 * Xs;
function Qs(e) {
	if (!e) return "never";
	let t = new Date(e);
	if (Number.isNaN(t.getTime())) return "invalid date";
	let n = new Intl.DateTimeFormat(void 0, {
		dateStyle: "short",
		timeStyle: "short"
	}).format(t), r = Date.now() - t.getTime();
	if (r < 0 || r >= Zs) return n;
	if (r < Ys) return `${n} (just now)`;
	let i = Math.floor(r / Ys);
	return i < 60 ? `${n} (${i} min ago)` : `${n} (${Math.floor(r / Xs)} h ago)`;
}
function $s(e) {
	if (!Number.isFinite(e) || e <= 0) return "0 s";
	if (e < 10) return `${Math.round(e * 10) / 10} s`;
	let t = Math.round(e);
	return t < 60 ? `${t} s` : `${Math.floor(t / 60)} min ${t % 60} s`;
}
function ec(e, t) {
	return `${e} ${t}${e === 1 ? "" : "s"}`;
}
//#endregion
//#region src/lib/worker-types.ts
function tc(e) {
	return typeof e == "object" && !!e && "error" in e && typeof e.error == "string";
}
function nc(e) {
	if (typeof e != "object" || !e) return !1;
	let t = e;
	return typeof t.world == "string" && Array.isArray(t.staged) && Array.isArray(t.merged) && typeof t.started == "string";
}
function rc(e) {
	return Object.entries(e).map(([e, t]) => tc(t) ? {
		world: e,
		report: null,
		error: t.error
	} : nc(t) ? {
		world: e,
		report: t,
		error: null
	} : {
		world: e,
		report: null,
		error: "unrecognized curriculum result"
	});
}
function ic(e) {
	return e ? {
		title: "No run recorded for this world yet.",
		detail: "The next worker run records one; runs from before this version are not split by world."
	} : {
		title: "No run recorded yet.",
		detail: "Run the worker to reflect on queued sessions."
	};
}
//#endregion
//#region src/components/WorkerStatus.svelte
var ac = /* @__PURE__ */ U("<p class=\"muted\">No worker status yet.</p>"), oc = /* @__PURE__ */ U("<div class=\"empty\"><strong>No worker status yet.</strong> Run the worker once to populate this pane.</div>"), sc = /* @__PURE__ */ U("<div class=\"meta\"><span></span> <span> </span> <span class=\"chip\">pending <strong> </strong></span> <span class=\"chip\">done <strong> </strong></span> <span>failed <strong> </strong></span> <span class=\"chip\"> </span></div>"), cc = /* @__PURE__ */ U("<p class=\"muted\">Nothing reflected.</p>"), lc = /* @__PURE__ */ U("<li class=\"mono\"> </li>"), uc = /* @__PURE__ */ U("<p class=\"muted\"> </p>"), dc = /* @__PURE__ */ U("<ul class=\"list\"></ul> <!>", 1), fc = /* @__PURE__ */ U("<p class=\"muted\">Nothing failed.</p>"), pc = /* @__PURE__ */ U("<p class=\"muted\">Nothing skipped.</p>"), mc = /* @__PURE__ */ U("<div class=\"meta\"><span class=\"chip\"> </span></div> <div class=\"run-lists svelte-vc9ed4\"><div class=\"svelte-vc9ed4\"><div class=\"muted\">Reflected</div> <!></div> <div class=\"svelte-vc9ed4\"><div class=\"muted\">Failed</div> <!></div> <div class=\"svelte-vc9ed4\"><div class=\"muted\">Skipped</div> <!></div></div>", 1), hc = /* @__PURE__ */ U("<div class=\"empty\"><strong> </strong> </div>"), gc = /* @__PURE__ */ U("<span class=\"chip\">dry run</span>"), _c = /* @__PURE__ */ U("<li> <!></li>"), vc = /* @__PURE__ */ U("<ul class=\"list muted\"></ul>"), yc = /* @__PURE__ */ U("<td> <!></td> <td class=\"num\"> <!></td> <td class=\"num\"> </td> <td class=\"num\"> </td> <td class=\"num\"> </td> <td class=\"num\"> </td> <td> </td> <td> </td> <td> </td>", 1), bc = /* @__PURE__ */ U("<td> </td> <td colspan=\"8\" class=\"error-text\"> </td>", 1), xc = /* @__PURE__ */ U("<tr><!></tr>"), Sc = /* @__PURE__ */ U("<div class=\"table-wrap\"><table><thead><tr><th scope=\"col\">world</th><th scope=\"col\" class=\"num\">staged</th><th scope=\"col\" class=\"num\">merged</th><th scope=\"col\" class=\"num\">gated out</th><th scope=\"col\" class=\"num\">dropped</th><th scope=\"col\" class=\"num\">escalated</th><th scope=\"col\">started</th><th scope=\"col\">duration</th><th scope=\"col\">error</th></tr></thead><tbody></tbody></table></div>"), Cc = /* @__PURE__ */ U("<div class=\"empty\"><strong>No curriculum data yet.</strong> Run the curriculum to see staged, merged and gated patterns per world.</div>"), wc = /* @__PURE__ */ U("<tr><td> </td><td> </td></tr>"), Tc = /* @__PURE__ */ U("<div class=\"table-wrap\"><table><thead><tr><th scope=\"col\">world</th><th scope=\"col\">last pass</th></tr></thead><tbody></tbody></table></div>"), Ec = /* @__PURE__ */ U("<div class=\"empty\"><strong>No curriculum runs recorded.</strong> Run the curriculum for a world to see its last pass time here.</div>"), Dc = /* @__PURE__ */ U("<div class=\"panel\"><div class=\"panel__head\"><span></span> <h3> </h3> <span class=\"spacer\"></span> <span class=\"chip\">pending <strong> </strong></span> <span class=\"chip\">done <strong> </strong></span> <span>failed <strong> </strong></span> <span class=\"chip\"> </span></div></div> <div class=\"panel\"><div class=\"panel__head\"><h3>Last run</h3></div> <div class=\"panel__body\"><!></div></div> <div class=\"panel\"><div class=\"panel__head\"><h3>Curriculum</h3></div> <div class=\"panel__body\"><!></div></div> <div class=\"panel\"><div class=\"panel__head\"><h3>Last curriculum pass per world</h3></div> <div class=\"panel__body\"><!></div></div>", 1), Oc = {
	hash: "svelte-vc9ed4",
	code: ".run-lists.svelte-vc9ed4 {display:flex;gap:1.5rem;flex-wrap:wrap;margin-top:0.5rem;}.run-lists.svelte-vc9ed4 > div:where(.svelte-vc9ed4) {min-width:10rem;}"
};
function kc(e, t) {
	We(t, !0), si(e, Oc);
	let n = X(t, "compact", 3, !1);
	function r(e) {
		return e.lock_held ? e.lock_pid === null ? "Running" : `Running, pid ${e.lock_pid}` : "Idle";
	}
	function i(e) {
		return e.finished ? $s((new Date(e.finished).getTime() - new Date(e.started).getTime()) / 1e3) : "not finished";
	}
	function a(e) {
		return Object.values(e.dropped).reduce((e, t) => e + t, 0);
	}
	function o(e) {
		let t = Object.entries(e.dropped);
		return t.length === 0 ? "none" : t.map(([e, t]) => `${e}: ${t}`).join(", ");
	}
	function s(e, t) {
		return t === void 0 ? 0 : Math.max(0, t - e.length);
	}
	function c(e) {
		let t = e.escalations ?? [];
		return t.length === 0 ? "none" : t.map((e) => `${e.pattern}: ${e.reason} (options: ${e.options.join(", ")})`).join("; ");
	}
	function l(e) {
		let t = Object.entries(e.gated_out);
		return t.length === 0 ? "none" : t.map(([e, t]) => `${e}: ${t}`).join(", ");
	}
	var u = Fr(), d = L(u), f = (e) => {
		var t = Fr(), r = L(t), i = (e) => {
			W(e, ac());
		}, a = (e) => {
			W(e, oc());
		};
		K(r, (e) => {
			n() ? e(i) : e(a, -1);
		}), W(e, t);
	}, p = (e) => {
		var n = sc(), i = I(n), a = z(i, 2), o = R(a, !0), s = z(a, 2), c = R(z(I(s)), !0);
		j(s);
		var l = z(s, 2), u = R(z(I(l)), !0);
		j(l);
		var d = z(l, 2), f = R(z(I(d)), !0);
		j(d);
		var p = R(z(d, 2));
		j(n), B((e, n) => {
			J(i, 1, di(t.status.lock_held ? "dot busy" : "dot ok")), G(o, e), G(c, t.status.pending), G(u, t.status.done), J(d, 1, di(t.status.failed > 0 ? "chip err" : "chip")), G(f, t.status.failed), G(p, `last run ${n ?? ""}`);
		}, [() => r(t.status), () => Qs(t.status.last_run)]), W(e, n);
	}, h = (e) => {
		var n = Dc(), u = L(n), d = I(u), f = I(d), p = z(f, 2), h = R(p, !0), g = z(p, 4), _ = R(z(I(g)), !0);
		j(g);
		var v = z(g, 2), y = R(z(I(v)), !0);
		j(v);
		var b = z(v, 2), x = R(z(I(b)), !0);
		j(b);
		var S = R(z(b, 2));
		j(d), j(u);
		var C = z(u, 2), w = z(I(C), 2), T = I(w), E = (e) => {
			let n = /* @__PURE__ */ M(() => t.status.last_summary);
			var r = mc(), i = L(r), a = R(I(i));
			j(i);
			var o = z(i, 2), c = I(o), l = z(I(c), 2), u = (e) => {
				W(e, cc());
			}, d = (e) => {
				var t = dc(), r = L(t);
				q(r, 20, () => V(n).reflected, (e) => e, (e, t) => {
					var n = lc(), r = R(n, !0);
					B(() => G(r, t)), W(e, n);
				}), j(r);
				var i = z(r, 2), a = (e) => {
					var t = uc(), r = R(t);
					B((e) => G(r, `+${e ?? ""} more`), [() => s(V(n).reflected, V(n).counts?.reflected)]), W(e, t);
				}, o = /* @__PURE__ */ M(() => s(V(n).reflected, V(n).counts?.reflected) > 0);
				K(i, (e) => {
					V(o) && e(a);
				}), W(e, t);
			};
			K(l, (e) => {
				V(n).reflected.length === 0 ? e(u) : e(d, -1);
			}), j(c);
			var f = z(c, 2), p = z(I(f), 2), m = (e) => {
				W(e, fc());
			}, h = (e) => {
				var t = dc(), r = L(t);
				q(r, 20, () => V(n).failed, (e) => e, (e, t) => {
					var n = lc(), r = R(n, !0);
					B(() => G(r, t)), W(e, n);
				}), j(r);
				var i = z(r, 2), a = (e) => {
					var t = uc(), r = R(t);
					B((e) => G(r, `+${e ?? ""} more`), [() => s(V(n).failed, V(n).counts?.failed)]), W(e, t);
				}, o = /* @__PURE__ */ M(() => s(V(n).failed, V(n).counts?.failed) > 0);
				K(i, (e) => {
					V(o) && e(a);
				}), W(e, t);
			};
			K(p, (e) => {
				V(n).failed.length === 0 ? e(m) : e(h, -1);
			}), j(f);
			var g = z(f, 2), _ = z(I(g), 2), v = (e) => {
				W(e, pc());
			}, y = (e) => {
				var t = dc(), r = L(t);
				q(r, 20, () => V(n).skipped, (e) => e, (e, t) => {
					var n = lc(), r = R(n, !0);
					B(() => G(r, t)), W(e, n);
				}), j(r);
				var i = z(r, 2), a = (e) => {
					var t = uc(), r = R(t);
					B((e) => G(r, `+${e ?? ""} more`), [() => s(V(n).skipped, V(n).counts?.skipped)]), W(e, t);
				}, o = /* @__PURE__ */ M(() => s(V(n).skipped, V(n).counts?.skipped) > 0);
				K(i, (e) => {
					V(o) && e(a);
				}), W(e, t);
			};
			K(_, (e) => {
				V(n).skipped.length === 0 ? e(v) : e(y, -1);
			}), j(g), j(o), B((e) => G(a, `duration ${e ?? ""}`), [() => $s(V(n).duration_s)]), W(e, r);
		}, ee = (e) => {
			let t = /* @__PURE__ */ M(() => ic(oa.gateway));
			var n = hc(), r = I(n), i = R(r, !0), a = z(r);
			j(n), B(() => {
				G(i, V(t).title), G(a, ` ${V(t).detail ?? ""}`);
			}), W(e, n);
		};
		K(T, (e) => {
			t.status.last_summary ? e(E) : e(ee, -1);
		}), j(w), j(C);
		var te = z(C, 2), D = z(I(te), 2), O = I(D), ne = (e) => {
			var n = Sc(), r = I(n), s = z(I(r));
			q(s, 21, () => rc(t.status.last_summary.curriculum), (e) => e.world, (e, t) => {
				var n = xc(), r = I(n), s = (e) => {
					let n = /* @__PURE__ */ M(() => V(t).report);
					var r = yc(), s = L(r), u = I(s), d = z(u), f = (e) => {
						W(e, gc());
					};
					K(d, (e) => {
						V(n).dry_run && e(f);
					}), j(s);
					var p = z(s, 2), h = I(p), g = z(h), _ = (e) => {
						var t = vc();
						q(t, 21, () => Object.entries(V(n).routed), ([e, t]) => e, (e, t) => {
							var r = /* @__PURE__ */ M(() => m(V(t), 2));
							let i = () => V(r)[0], a = () => V(r)[1];
							var o = _c(), s = I(o), c = z(s), l = (e) => {
								W(e, Pr("(not staged)"));
							}, u = /* @__PURE__ */ M(() => !V(n).staged.includes(i()));
							K(c, (e) => {
								V(u) && e(l);
							}), j(o), B(() => {
								Y(o, "title", a().reason), G(s, `${i() ?? ""}: ${(a().drafted === a().type ? a().type : `${a().drafted} -> ${a().type}`) ?? ""}`);
							}), W(e, o);
						}), j(t), W(e, t);
					}, v = /* @__PURE__ */ M(() => V(n).routed && Object.keys(V(n).routed).length > 0);
					K(g, (e) => {
						V(v) && e(_);
					}), j(p);
					var y = z(p, 2), b = R(y, !0), x = z(y, 2), S = R(x, !0), C = z(x, 2), w = R(C, !0), T = z(C, 2), E = R(T, !0), ee = z(T, 2), te = R(ee, !0), D = z(ee, 2), O = R(D, !0), ne = z(D, 2), re = R(ne, !0);
					B((e, r, i, a, o, s, c, l) => {
						G(u, `${V(t).world ?? ""} `), Y(p, "title", e), G(h, `${V(n).staged.length ?? ""} `), G(b, V(n).merged.length), Y(x, "title", r), G(S, i), Y(C, "title", a), G(w, o), Y(T, "title", s), G(E, V(n).escalations?.length ?? 0), G(te, c), G(O, l), J(ne, 1, di(V(n).error ? "error-text" : "")), G(re, V(n).error ?? "");
					}, [
						() => V(n).staged.join(", ") || "none",
						() => l(V(n)),
						() => Object.keys(V(n).gated_out).length,
						() => o(V(n)),
						() => a(V(n)),
						() => c(V(n)),
						() => Qs(V(n).started),
						() => i(V(n))
					]), W(e, r);
				}, u = (e) => {
					var n = bc(), r = L(n), i = R(r, !0), a = R(z(r, 2), !0);
					B(() => {
						G(i, V(t).world), G(a, V(t).error ?? "Unknown error.");
					}), W(e, n);
				};
				K(r, (e) => {
					V(t).report ? e(s) : e(u, -1);
				}), j(n), W(e, n);
			}), j(s), j(r), j(n), W(e, n);
		}, re = /* @__PURE__ */ M(() => t.status.last_summary && Object.keys(t.status.last_summary.curriculum).length > 0), ie = (e) => {
			W(e, Cc());
		};
		K(O, (e) => {
			V(re) ? e(ne) : e(ie, -1);
		}), j(D), j(te);
		var ae = z(te, 2), oe = z(I(ae), 2), se = I(oe), ce = (e) => {
			var n = Tc(), r = I(n), i = z(I(r));
			q(i, 21, () => Object.entries(t.status.last_curriculum), ([e, t]) => e, (e, t) => {
				var n = /* @__PURE__ */ M(() => m(V(t), 2));
				let r = () => V(n)[0], i = () => V(n)[1];
				var a = wc(), o = I(a), s = R(o, !0), c = R(z(o), !0);
				j(a), B((e) => {
					G(s, r()), G(c, e);
				}, [() => Qs(i())]), W(e, a);
			}), j(i), j(r), j(n), W(e, n);
		}, le = /* @__PURE__ */ M(() => Object.keys(t.status.last_curriculum).length > 0), ue = (e) => {
			W(e, Ec());
		};
		K(se, (e) => {
			V(le) ? e(ce) : e(ue, -1);
		}), j(oe), j(ae), B((e, n) => {
			J(f, 1, di(t.status.lock_held ? "dot busy" : "dot ok")), G(h, e), G(_, t.status.pending), G(y, t.status.done), J(b, 1, di(t.status.failed > 0 ? "chip err" : "chip")), G(x, t.status.failed), G(S, `last run ${n ?? ""}`);
		}, [() => r(t.status), () => Qs(t.status.last_run)]), W(e, n);
	};
	K(d, (e) => {
		t.status ? n() ? e(p, 1) : e(h, -1) : e(f);
	}), W(e, u), Ge();
}
//#endregion
//#region src/components/Skeleton.svelte
var Ac = /* @__PURE__ */ U("<span class=\"skeleton\" aria-hidden=\"true\"></span>");
function jc(e, t) {
	let n = X(t, "width", 3, "100%"), r = X(t, "height", 3, "1em"), i = X(t, "radius", 3, "var(--r-sm)");
	var a = Ac();
	let o;
	B(() => o = vi(a, "", o, {
		width: n(),
		height: r(),
		"border-radius": i()
	})), W(e, a);
}
//#endregion
//#region src/lib/chart.ts
function Mc(e, t, n) {
	return t <= 0 ? n : n * (1 - Math.min(Math.max(e / t, 0), 1));
}
var Nc = [
	"Jan",
	"Feb",
	"Mar",
	"Apr",
	"May",
	"Jun",
	"Jul",
	"Aug",
	"Sep",
	"Oct",
	"Nov",
	"Dec"
];
function Pc(e) {
	let [, t, n] = e.split("-"), r = Nc[Number(t) - 1] ?? t;
	return `${Number(n)} ${r}`;
}
function Fc(e) {
	return e.reduce((e, t) => e + t.count, 0);
}
function Ic(e, t) {
	if (e <= 0) return [0, 1];
	let n = Math.max(t - 1, 1), r = 1;
	for (let t = 1;; t *= 10) {
		let i = [
			1,
			2,
			5
		].map((e) => e * t).find((t) => Math.ceil(e / t) <= n);
		if (i !== void 0) {
			r = i;
			break;
		}
	}
	let i = Math.ceil(e / r) * r;
	return Array.from({ length: i / r + 1 }, (e, t) => t * r);
}
//#endregion
//#region src/components/charts/BarChart.svelte
var Lc = /* @__PURE__ */ U("<div class=\"chart__empty\">No activity in this window</div>"), Rc = /* @__PURE__ */ U("<span> </span>"), zc = /* @__PURE__ */ Nr("<line x1=\"0\" vector-effect=\"non-scaling-stroke\"></line>"), Bc = /* @__PURE__ */ Nr("<rect><title> </title></rect>"), Vc = /* @__PURE__ */ U("<div class=\"chart__xaxis\"><span> </span> <!> <span> </span></div>"), Hc = /* @__PURE__ */ U("<div class=\"chart__plot\"><div class=\"chart__yaxis\"></div> <svg class=\"chart__svg\" preserveAspectRatio=\"none\" width=\"100%\"><!><!></svg></div> <!>", 1), Uc = /* @__PURE__ */ U("<li><span class=\"chart__swatch\"></span> <strong> </strong></li>"), Wc = /* @__PURE__ */ U("<figure class=\"chart\" role=\"img\"><figcaption class=\"chart__title\"> </figcaption> <!> <ul class=\"chart__legend\"></ul></figure>");
function Gc(e, t) {
	We(t, !0);
	let n = X(t, "height", 3, 120), r = X(t, "stacked", 3, !1), i = {
		accent: "var(--accent)",
		ok: "var(--ok)",
		warn: "var(--warn)",
		err: "var(--err)",
		muted: "var(--muted)"
	}, a = /* @__PURE__ */ M(() => t.series[0]?.points.map((e) => e.day) ?? []), o = /* @__PURE__ */ M(() => Math.max(V(a).length * 10, 10)), s = /* @__PURE__ */ M(() => {
		let e = r() ? V(a).map((e, n) => t.series.reduce((e, t) => e + (t.points[n]?.count ?? 0), 0)) : t.series.flatMap((e) => e.points.map((e) => e.count));
		return Math.max(0, ...e);
	}), c = /* @__PURE__ */ M(() => t.series.some((e) => Fc(e.points) > 0)), l = /* @__PURE__ */ M(() => t.series.map((e) => `${e.label} ${Fc(e.points)}`).join(", ")), u = /* @__PURE__ */ M(() => Ic(V(s), 4)), d = /* @__PURE__ */ M(() => V(u).at(-1) ?? 1), f = /* @__PURE__ */ M(() => [...V(u)].reverse()), p = /* @__PURE__ */ M(() => {
		if (V(a).length === 0) return null;
		let e = Pc(V(a)[0]), t = Pc(V(a)[V(a).length - 1]);
		if (V(a).length <= 2) return {
			first: e,
			middle: null,
			last: t
		};
		let n = Math.floor((V(a).length - 1) / 2);
		return {
			first: e,
			middle: Pc(V(a)[n]),
			last: t
		};
	}), m = /* @__PURE__ */ M(() => V(a).map((e, i) => {
		if (r()) {
			let r = 0;
			return {
				day: e,
				segments: t.series.map((t) => {
					let a = t.points[i]?.count ?? 0, o = Mc(r + a, V(d), n()), s = Mc(r, V(d), n());
					return r += a, {
						x: i * 10 + 1,
						y: o,
						width: 8,
						height: Math.max(s - o, 0),
						tone: t.tone,
						label: `${Pc(e)}: ${a}`
					};
				})
			};
		}
		let a = 8 / Math.max(t.series.length, 1);
		return {
			day: e,
			segments: t.series.map((t, r) => {
				let o = t.points[i]?.count ?? 0, s = Mc(o, V(d), n());
				return {
					x: i * 10 + 1 + r * a,
					y: s,
					width: a,
					height: Math.max(n() - s, 0),
					tone: t.tone,
					label: `${Pc(e)}: ${o}`
				};
			})
		};
	}));
	var h = Wc(), g = I(h), _ = R(g, !0), v = z(g, 2), y = (e) => {
		W(e, Lc());
	}, b = (e) => {
		var t = Hc(), r = L(t), a = I(r);
		q(a, 20, () => V(f), (e) => e, (e, t) => {
			var n = Rc(), r = R(n, !0);
			B((e) => G(r, e), [() => Math.round(t)]), W(e, n);
		}), j(a);
		var s = z(a, 2), c = I(s);
		q(c, 16, () => V(u), (e) => e, (e, t) => {
			var r = zc();
			B((e, n) => {
				Y(r, "x2", V(o)), Y(r, "y1", e), Y(r, "y2", n), J(r, 0, di(t === 0 ? "chart__baseline" : "chart__gridline"));
			}, [() => Mc(t, V(d), n()), () => Mc(t, V(d), n())]), W(e, r);
		}), q(z(c), 17, () => V(m), (e) => e.day, (e, t) => {
			var n = Fr();
			q(L(n), 17, () => V(t).segments, Yr, (e, t) => {
				var n = Fr(), r = L(n), a = (e) => {
					var n = Bc(), r = R(I(n), !0);
					j(n), B(() => {
						Y(n, "x", V(t).x), Y(n, "y", V(t).y), Y(n, "width", V(t).width), Y(n, "height", V(t).height), Y(n, "fill", i[V(t).tone]), G(r, V(t).label);
					}), W(e, n);
				};
				K(r, (e) => {
					V(t).height > 0 && e(a);
				}), W(e, n);
			}), W(e, n);
		}), j(s), j(r);
		var l = z(r, 2), h = (e) => {
			var t = Vc(), n = I(t), r = R(n, !0), i = z(n, 2), a = (e) => {
				var t = Rc(), n = R(t, !0);
				B(() => G(n, V(p).middle)), W(e, t);
			};
			K(i, (e) => {
				V(p).middle && e(a);
			});
			var o = R(z(i, 2), !0);
			j(t), B(() => {
				G(r, V(p).first), G(o, V(p).last);
			}), W(e, t);
		};
		K(l, (e) => {
			V(p) && e(h);
		}), B(() => {
			vi(a, `height: ${n()}px`), Y(s, "viewBox", `0 0 ${V(o)} ${n()}`), Y(s, "height", n());
		}), W(e, t);
	};
	K(v, (e) => {
		V(c) ? e(b, -1) : e(y);
	});
	var x = z(v, 2);
	q(x, 21, () => t.series, (e) => e.label, (e, t) => {
		var n = Uc(), r = I(n);
		let a;
		var o = z(r), s = R(z(o), !0);
		j(n), B((e) => {
			a = vi(r, "", a, { background: i[V(t).tone] }), G(o, `${V(t).label ?? ""} `), G(s, e);
		}, [() => Fc(V(t).points)]), W(e, n);
	}), j(x), j(h), B(() => {
		Y(h, "aria-label", `${t.title}: ${V(l)}`), G(_, t.title);
	}), W(e, h), Ge();
}
//#endregion
//#region src/components/charts/LineChart.svelte
var Kc = /* @__PURE__ */ U("<div class=\"chart__empty\">No activity in this window</div>"), qc = /* @__PURE__ */ U("<span> </span>"), Jc = /* @__PURE__ */ Nr("<line x1=\"0\" vector-effect=\"non-scaling-stroke\"></line>"), Yc = /* @__PURE__ */ Nr("<circle r=\"1.6\"><title> </title></circle>"), Xc = /* @__PURE__ */ Nr("<polyline fill=\"none\" stroke-width=\"1.5\" vector-effect=\"non-scaling-stroke\"></polyline><!>", 1), Zc = /* @__PURE__ */ U("<div class=\"chart__xaxis\"><span> </span> <!> <span> </span></div>"), Qc = /* @__PURE__ */ U("<div class=\"chart__plot\"><div class=\"chart__yaxis\"></div> <svg class=\"chart__svg\" preserveAspectRatio=\"none\" width=\"100%\"><!><!></svg></div> <!>", 1), $c = /* @__PURE__ */ U("<li><span class=\"chart__swatch\"></span> <strong> </strong></li>"), el = /* @__PURE__ */ U("<figure class=\"chart\" role=\"img\"><figcaption class=\"chart__title\"> </figcaption> <!> <ul class=\"chart__legend\"></ul></figure>");
function tl(e, t) {
	We(t, !0);
	let n = X(t, "height", 3, 120), r = {
		accent: "var(--accent)",
		ok: "var(--ok)",
		warn: "var(--warn)",
		err: "var(--err)",
		muted: "var(--muted)"
	}, i = /* @__PURE__ */ M(() => t.series[0]?.points.map((e) => e.day) ?? []), a = /* @__PURE__ */ M(() => Math.max(V(i).length * 10, 10)), o = /* @__PURE__ */ M(() => Math.max(0, ...t.series.flatMap((e) => e.points.map((e) => e.count)))), s = /* @__PURE__ */ M(() => t.series.some((e) => Fc(e.points) > 0)), c = /* @__PURE__ */ M(() => t.series.map((e) => `${e.label} ${Fc(e.points)}`).join(", ")), l = /* @__PURE__ */ M(() => Ic(V(o), 4)), u = /* @__PURE__ */ M(() => V(l).at(-1) ?? 1), d = /* @__PURE__ */ M(() => [...V(l)].reverse()), f = /* @__PURE__ */ M(() => {
		if (V(i).length === 0) return null;
		let e = Pc(V(i)[0]), t = Pc(V(i)[V(i).length - 1]);
		if (V(i).length <= 2) return {
			first: e,
			middle: null,
			last: t
		};
		let n = Math.floor((V(i).length - 1) / 2);
		return {
			first: e,
			middle: Pc(V(i)[n]),
			last: t
		};
	}), p = /* @__PURE__ */ M(() => t.series.map((e) => {
		let t = e.points.map((e, t) => ({
			x: t * 10 + 5,
			y: Mc(e.count, V(u), n()),
			label: `${Pc(e.day)}: ${e.count}`
		}));
		return {
			label: e.label,
			tone: e.tone,
			points: t,
			polyline: t.map((e) => `${e.x},${e.y}`).join(" ")
		};
	}));
	var m = el(), h = I(m), g = R(h, !0), _ = z(h, 2), v = (e) => {
		W(e, Kc());
	}, y = (e) => {
		var t = Qc(), i = L(t), o = I(i);
		q(o, 20, () => V(d), (e) => e, (e, t) => {
			var n = qc(), r = R(n, !0);
			B((e) => G(r, e), [() => Math.round(t)]), W(e, n);
		}), j(o);
		var s = z(o, 2), c = I(s);
		q(c, 16, () => V(l), (e) => e, (e, t) => {
			var r = Jc();
			B((e, n) => {
				Y(r, "x2", V(a)), Y(r, "y1", e), Y(r, "y2", n), J(r, 0, di(t === 0 ? "chart__baseline" : "chart__gridline"));
			}, [() => Mc(t, V(u), n()), () => Mc(t, V(u), n())]), W(e, r);
		}), q(z(c), 17, () => V(p), (e) => e.label, (e, t) => {
			var n = Xc(), i = L(n);
			q(z(i), 17, () => V(t).points, Yr, (e, n) => {
				var i = Yc(), a = R(I(i), !0);
				j(i), B(() => {
					Y(i, "cx", V(n).x), Y(i, "cy", V(n).y), Y(i, "fill", r[V(t).tone]), G(a, V(n).label);
				}), W(e, i);
			}), B(() => {
				Y(i, "points", V(t).polyline), Y(i, "stroke", r[V(t).tone]);
			}), W(e, n);
		}), j(s), j(i);
		var m = z(i, 2), h = (e) => {
			var t = Zc(), n = I(t), r = R(n, !0), i = z(n, 2), a = (e) => {
				var t = qc(), n = R(t, !0);
				B(() => G(n, V(f).middle)), W(e, t);
			};
			K(i, (e) => {
				V(f).middle && e(a);
			});
			var o = R(z(i, 2), !0);
			j(t), B(() => {
				G(r, V(f).first), G(o, V(f).last);
			}), W(e, t);
		};
		K(m, (e) => {
			V(f) && e(h);
		}), B(() => {
			vi(o, `height: ${n()}px`), Y(s, "viewBox", `0 0 ${V(a)} ${n()}`), Y(s, "height", n());
		}), W(e, t);
	};
	K(_, (e) => {
		V(s) ? e(y, -1) : e(v);
	});
	var b = z(_, 2);
	q(b, 21, () => t.series, (e) => e.label, (e, t) => {
		var n = $c(), i = I(n);
		let a;
		var o = z(i), s = R(z(o), !0);
		j(n), B((e) => {
			a = vi(i, "", a, { background: r[V(t).tone] }), G(o, `${V(t).label ?? ""} `), G(s, e);
		}, [() => Fc(V(t).points)]), W(e, n);
	}), j(b), j(m), B(() => {
		Y(m, "aria-label", `${t.title}: ${V(c)}`), G(g, t.title);
	}), W(e, m), Ge();
}
//#endregion
//#region src/panes/Overview.svelte
var nl = (e, t = d) => {
	var n = Fr(), r = L(n), i = (e) => {
		jc(e, {
			width: "3ch",
			height: "1.6em"
		});
	}, a = (e) => {
		var n = rl(), r = R(n, !0);
		B(() => {
			Y(n, "title", t().error), G(r, t().error);
		}), W(e, n);
	}, o = (e) => {
		var n = Pr();
		B(() => G(n, t().value)), W(e, n);
	};
	K(r, (e) => {
		t().status === "loading" ? e(i) : t().status === "error" ? e(a, 1) : e(o, -1);
	}), W(e, n);
}, rl = /* @__PURE__ */ U("<span class=\"chip err stage__err svelte-1b89y0\"> </span>"), il = /* @__PURE__ */ U("<p class=\"notice error\"> </p>"), al = /* @__PURE__ */ U("<div class=\"grid\"><!> <!> <!></div>"), ol = /* @__PURE__ */ U("<p class=\"meta\"> </p>"), sl = /* @__PURE__ */ U("<div class=\"grid\"><!> <!> <div class=\"history__proposals svelte-1b89y0\"><!> <!></div></div>"), cl = /* @__PURE__ */ U("<p class=\"muted\">Loading the worker state.</p>"), ll = /* @__PURE__ */ U("<!> <p class=\"meta\">Full history and the curriculum plan live in the Loop pane.</p>", 1), ul = /* @__PURE__ */ U("<p class=\"muted\">Loading the provider state.</p>"), dl = /* @__PURE__ */ U("<div class=\"empty\"><strong>No world is configured.</strong> Run <code>sil init</code> to write config.yaml and the first world.</div>"), fl = /* @__PURE__ */ U("<li><div class=\"row__title\"><span class=\"grow\"> </span> <span class=\"badge\"> </span></div> <p class=\"meta\"><span></span> </p></li>"), pl = /* @__PURE__ */ U("<ul class=\"list\"></ul>"), ml = /* @__PURE__ */ U("<dl class=\"kv svelte-1b89y0\"><dt>Config</dt> <dd class=\"svelte-1b89y0\"> </dd> <dt>Models</dt> <dd class=\"svelte-1b89y0\"> </dd> <dt>State</dt> <dd class=\"svelte-1b89y0\"> </dd> <dt>Plugin</dt> <dd class=\"svelte-1b89y0\"> </dd></dl>"), hl = /* @__PURE__ */ U("<p class=\"muted\">Loading the paths.</p>"), gl = /* @__PURE__ */ U("<div class=\"toolbar\"><button>Refresh</button> <button class=\"primary\">Run worker</button> <button>Run curriculum</button> <span class=\"toolbar__spacer\"></span> <span class=\"meta\"> </span></div> <section class=\"loopband svelte-1b89y0\" aria-label=\"Loop stages\"><ol class=\"loopband__track svelte-1b89y0\"><li class=\"stage svelte-1b89y0\"><a class=\"stage__link svelte-1b89y0\" href=\"#/queue\"><span class=\"stage__value svelte-1b89y0\"><!></span> <span class=\"stage__label svelte-1b89y0\">Sessions waiting</span> <span class=\"stage__hint svelte-1b89y0\">Queued by the hook</span></a></li> <li class=\"stage svelte-1b89y0\"><a class=\"stage__link svelte-1b89y0\" href=\"#/reflections\"><span class=\"stage__value svelte-1b89y0\"><!></span> <span class=\"stage__label svelte-1b89y0\">Reflections</span> <span class=\"stage__hint svelte-1b89y0\"> </span></a></li> <li class=\"stage svelte-1b89y0\"><a class=\"stage__link svelte-1b89y0\" href=\"#/loop\"><span class=\"stage__value svelte-1b89y0\"><!></span> <span class=\"stage__label svelte-1b89y0\">Patterns ready</span> <span class=\"stage__hint svelte-1b89y0\"> </span></a></li> <li><a class=\"stage__link svelte-1b89y0\"><span class=\"stage__value svelte-1b89y0\"><!></span> <span class=\"stage__label svelte-1b89y0\">Waiting for review</span> <span class=\"stage__hint svelte-1b89y0\"> </span></a></li> <li class=\"stage svelte-1b89y0\"><a class=\"stage__link svelte-1b89y0\" href=\"#/artifacts\"><span class=\"stage__value svelte-1b89y0\"><!></span> <span class=\"stage__label svelte-1b89y0\">Live artifacts</span> <span class=\"stage__hint svelte-1b89y0\">Accepted and tracked</span></a></li></ol> <div class=\"loopband__return svelte-1b89y0\"><span class=\"svelte-1b89y0\"><!> </span></div></section> <!> <section class=\"history-section svelte-1b89y0\" aria-label=\"Last 30 days\"><div class=\"section-title\"></div> <!></section> <div class=\"grid\"><section class=\"panel\"><div class=\"panel__head\"><h3>Worker</h3></div> <div class=\"panel__body\"><!></div></section> <section class=\"panel\"><div class=\"panel__head\"><h3>Providers</h3> <span class=\"spacer\"></span> <span class=\"badge\"> </span></div> <div class=\"panel__body\"><!></div></section> <section class=\"panel\"><div class=\"panel__head\"><h3>This install</h3></div> <div class=\"panel__body\"><!></div></section></div>", 1), _l = {
	hash: "svelte-1b89y0",
	code: ".loopband.svelte-1b89y0 {margin-bottom:1.6rem;}.loopband__track.svelte-1b89y0 {display:grid;grid-template-columns:repeat(auto-fit, minmax(9.5rem, 1fr));margin:0;padding:0;list-style:none;border:1px solid var(--border);border-radius:var(--r-lg);background:var(--surface);overflow:hidden;}.stage.svelte-1b89y0 + .stage:where(.svelte-1b89y0) {border-left:1px solid var(--border);}.stage__link.svelte-1b89y0 {display:flex;flex-direction:column;gap:0.1rem;height:100%;padding:0.85rem 0.95rem 0.95rem;color:inherit;text-decoration:none;}.stage__link.svelte-1b89y0:hover {background:var(--panel);}.stage__value.svelte-1b89y0 {display:flex;align-items:center;font-size:var(--fs-xl);font-weight:600;line-height:1.1;letter-spacing:-0.03em;font-variant-numeric:tabular-nums;}.stage__err.svelte-1b89y0 {max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:var(--fs-xs);font-weight:500;}.stage__label.svelte-1b89y0 {font-size:var(--fs-sm);font-weight:500;}.stage__hint.svelte-1b89y0 {font-size:var(--fs-xs);color:var(--muted);}\n\n  /* The review stage is the only place a human is required, so it is the only\n     stage that gets tinted, and only while it holds work. */.stage.is-gate.svelte-1b89y0 {background:var(--accent-soft);}.stage.is-gate.svelte-1b89y0 .stage__value:where(.svelte-1b89y0),\n  .stage.is-gate.svelte-1b89y0 .stage__label:where(.svelte-1b89y0) {color:var(--accent);}\n\n  /* Draws the return path of the loop: accepted lessons go back into the next\n     session, which is what makes this a loop and not a funnel. */.loopband__return.svelte-1b89y0 {position:relative;height:2rem;margin:0 2rem;border:1px solid var(--border);border-top:none;border-radius:0 0 var(--r-lg) var(--r-lg);}.loopband__return.svelte-1b89y0 span:where(.svelte-1b89y0) {position:absolute;left:50%;bottom:-0.65rem;transform:translateX(-50%);display:flex;align-items:center;gap:0.3rem;padding:0 0.6rem;background:var(--bg);color:var(--muted);font-size:var(--fs-xs);white-space:nowrap;}.history-section.svelte-1b89y0 {margin-bottom:1.6rem;}.history__proposals.svelte-1b89y0 {display:flex;flex-direction:column;gap:0.4rem;}.kv.svelte-1b89y0 dd:where(.svelte-1b89y0) {overflow-wrap:anywhere;}"
};
function vl(e, t) {
	We(t, !0), si(e, _l);
	let n = { status: "loading" }, r = /* @__PURE__ */ P(null), i = /* @__PURE__ */ P(Xt(n)), a = /* @__PURE__ */ P(Xt(n)), o = /* @__PURE__ */ P(Xt(n)), s = /* @__PURE__ */ P(Xt(n)), c = /* @__PURE__ */ P(Xt(n)), l = /* @__PURE__ */ P(Xt(n)), u = /* @__PURE__ */ P(null), d = /* @__PURE__ */ P(null), f = /* @__PURE__ */ P(null), p = /* @__PURE__ */ P(null), m = /* @__PURE__ */ P(null), h = /* @__PURE__ */ P(null), g = /* @__PURE__ */ P(!1), _ = /* @__PURE__ */ P(Xt({ status: "loading" }));
	async function v(e, t) {
		try {
			let n = await Z(e, t);
			return {
				status: "ok",
				value: Array.isArray(n) ? n.length : 0
			};
		} catch (e) {
			return {
				status: "error",
				error: e.message
			};
		}
	}
	async function y(e, t) {
		try {
			return {
				status: "ok",
				value: (await Z(e, t)).total
			};
		} catch (e) {
			return {
				status: "error",
				error: e.message
			};
		}
	}
	async function b() {
		if (V(g)) return;
		F(g, !0);
		let e = Q.world;
		try {
			F(r, await Z("health.report", {}), !0), F(h, null);
		} catch (e) {
			F(h, e.message, !0), $(`Could not read the health report: ${V(h)}`);
		}
		let [t, n, _, b, x, S] = await Promise.all([
			(async () => {
				try {
					return {
						status: "ok",
						value: (await Z("queue.list", {})).pending.length
					};
				} catch (e) {
					return {
						status: "error",
						error: e.message
					};
				}
			})(),
			y("reflections.count", { world: e }),
			(async () => {
				try {
					let t = await Z("curriculum.plan", { world: e }), n = t.actions.filter((e) => e.action === "escalate");
					return {
						stat: {
							status: "ok",
							value: t.actions.filter((e) => e.action === "promote").length
						},
						threshold: t.threshold,
						escalations: js(t.actions),
						escalatedPatterns: n.map((e) => e.pattern)
					};
				} catch (e) {
					return {
						stat: {
							status: "error",
							error: e.message
						},
						threshold: null,
						escalations: null,
						escalatedPatterns: null
					};
				}
			})(),
			(async () => {
				try {
					let t = await Z("review.queue", { world: e });
					return {
						stat: {
							status: "ok",
							value: t.length
						},
						patterns: t.map((e) => e.pattern)
					};
				} catch (e) {
					return {
						stat: {
							status: "error",
							error: e.message
						},
						patterns: null
					};
				}
			})(),
			v("artifacts.scorecards", { world: e }),
			v("lessons.list", { world: e })
		]);
		F(i, t, !0), F(a, n, !0), F(o, _.stat, !0), F(u, _.threshold, !0), F(d, _.escalations, !0), F(p, _.escalatedPatterns, !0), F(s, b.stat, !0), F(f, b.patterns, !0), F(c, x, !0), F(l, S, !0), F(m, (/* @__PURE__ */ new Date()).toISOString(), !0), F(g, !1);
	}
	async function x() {
		F(_, { status: "loading" }, !0);
		try {
			let e = await Z("history.series", {
				world: Q.world,
				days: 30
			});
			F(_, {
				status: "ok",
				data: e
			}, !0);
		} catch (e) {
			F(_, {
				status: "error",
				error: e.message
			}, !0);
		}
	}
	function S() {
		b(), x();
	}
	let C = /* @__PURE__ */ M(() => {
		if (V(_).status !== "ok" || !V(_).data) return "";
		let e = V(_).data.since.proposals_staged;
		if (!e) return "Tracking starts with this version.";
		let t = new Date(e);
		if (Number.isNaN(t.getTime())) return "";
		let n = /* @__PURE__ */ new Date();
		return n.setDate(n.getDate() - (V(_).data.days - 1)), n.setHours(0, 0, 0, 0), t <= n ? "" : `Tracked since ${t.toLocaleDateString(void 0, {
			day: "numeric",
			month: "short",
			year: "numeric"
		})}.`;
	});
	async function w() {
		try {
			$(`Worker started, pid ${(await Z("loop.run", { world: Q.world })).pid}`, "ok");
		} catch (e) {
			$(`Could not start the worker: ${e.message}`);
		}
	}
	async function T() {
		try {
			$(`Curriculum started, pid ${(await Z("curriculum.run", { world: Q.world })).pid}`, "ok");
		} catch (e) {
			$(`Could not start the curriculum: ${e.message}`);
		}
	}
	let E = /* @__PURE__ */ M(() => V(s).status !== "ok" || V(f) === null || V(p) === null ? V(s) : {
		status: "ok",
		value: Ps(V(f), V(p))
	});
	function ee(e) {
		return e.status === "ok" ? e.value : 0;
	}
	function te(e, t) {
		return e.status === "error" ? "Status unknown" : Ms(ee(e), t);
	}
	function D(e) {
		return Ls(e.status === "ok" ? e.value : null, 500);
	}
	let O = /* @__PURE__ */ M(() => V(r) ? Object.entries(V(r).providers).map(([e, t]) => {
		if ("error" in t && t.error && !("endpoints" in t)) return {
			world: e,
			endpoint: "none",
			dot: "err",
			text: t.error
		};
		let n = t, r = n.endpoints?.find((e) => e.active) ?? n.endpoints?.[0] ?? null;
		return r ? r.reachable === null ? {
			world: e,
			endpoint: r.name,
			dot: "warn",
			text: "Not checked"
		} : {
			world: e,
			endpoint: r.name,
			dot: r.reachable ? "ok" : "err",
			text: r.reachable ? "Reachable" : "Unreachable"
		} : {
			world: e,
			endpoint: n.endpoint ?? "none",
			dot: "",
			text: "No endpoint configured"
		};
	}) : []);
	Ui(S);
	var ne = gl(), re = L(ne), ie = I(re), ae = z(ie, 2), oe = z(ae, 2), se = R(z(oe, 4));
	j(re);
	var ce = z(re, 2), le = I(ce), ue = I(le), de = I(ue), fe = I(de);
	nl(I(fe), () => V(i)), j(fe), we(4), j(de), j(ue);
	var pe = z(ue, 2), me = I(pe), he = I(me);
	nl(I(he), () => V(a)), j(he);
	var ge = R(z(he, 4), !0);
	j(me), j(pe);
	var _e = z(pe, 2), ve = I(_e), ye = I(ve);
	nl(I(ye), () => V(o)), j(ye);
	var be = R(z(ye, 4), !0);
	j(ve), j(_e);
	var k = z(_e, 2);
	let xe;
	var A = I(k), Se = I(A);
	nl(I(Se), () => V(E)), j(Se);
	var Ce = R(z(Se, 4), !0);
	j(A), j(k);
	var Te = z(k, 2), Ee = I(Te), De = I(Ee);
	nl(I(De), () => V(c)), j(De), we(4), j(Ee), j(Te), j(le);
	var Oe = z(le, 2), ke = I(Oe), Ae = I(ke);
	nl(Ae, () => V(l));
	var je = z(Ae);
	j(ke), j(Oe), j(ce);
	var Me = z(ce, 2), Ne = (e) => {
		var t = il(), n = R(t);
		B(() => G(n, `Could not read the health report: ${V(h) ?? ""}. Check that the loop is installed and that config.yaml exists.`)), W(e, t);
	};
	K(Me, (e) => {
		V(h) && e(Ne);
	});
	var Pe = z(Me, 2), Fe = I(Pe);
	Fe.textContent = "Last 30 days";
	var Ie = z(Fe, 2), Le = (e) => {
		var t = al(), n = I(t);
		jc(n, { height: "120px" });
		var r = z(n, 2);
		jc(r, { height: "120px" }), jc(z(r, 2), { height: "120px" }), j(t), W(e, t);
	}, Re = (e) => {
		var t = il(), n = R(t);
		B(() => G(n, `Could not load the history charts: ${V(_).error ?? ""}`)), W(e, t);
	}, ze = (e) => {
		var t = sl(), n = I(t);
		{
			let e = /* @__PURE__ */ M(() => [{
				label: "Done",
				tone: "ok",
				points: V(_).data.series.sessions_done
			}, {
				label: "Failed",
				tone: "err",
				points: V(_).data.series.sessions_failed
			}]);
			Gc(n, {
				title: "Sessions",
				stacked: !0,
				get series() {
					return V(e);
				}
			});
		}
		var r = z(n, 2);
		{
			let e = /* @__PURE__ */ M(() => [{
				label: "Reflections",
				tone: "accent",
				points: V(_).data.series.reflections
			}]);
			tl(r, {
				title: "Reflections",
				get series() {
					return V(e);
				}
			});
		}
		var i = z(r, 2), a = I(i);
		{
			let e = /* @__PURE__ */ M(() => [
				{
					label: "Staged",
					tone: "muted",
					points: V(_).data.series.proposals_staged
				},
				{
					label: "Accepted",
					tone: "ok",
					points: V(_).data.series.proposals_accepted
				},
				{
					label: "Rejected",
					tone: "err",
					points: V(_).data.series.proposals_rejected
				},
				{
					label: "Rerouted",
					tone: "accent",
					points: V(_).data.series.proposals_rerouted
				}
			]);
			tl(a, {
				title: "Proposals",
				get series() {
					return V(e);
				}
			});
		}
		var o = z(a, 2), s = (e) => {
			var t = ol(), n = R(t, !0);
			B(() => G(n, V(C))), W(e, t);
		};
		K(o, (e) => {
			V(C) && e(s);
		}), j(i), j(t), W(e, t);
	};
	K(Ie, (e) => {
		V(_).status === "loading" ? e(Le) : V(_).status === "error" ? e(Re, 1) : V(_).data && e(ze, 2);
	}), j(Pe);
	var Be = z(Pe, 2), Ve = I(Be), He = z(I(Ve), 2), Ue = I(He), Ke = (e) => {
		W(e, cl());
	}, qe = (e) => {
		var t = il(), n = R(t, !0);
		B(() => G(n, V(r).worker.error)), W(e, t);
	}, Je = (e) => {
		var t = ll();
		kc(L(t), {
			get status() {
				return V(r).worker;
			},
			compact: !0
		}), we(2), W(e, t);
	};
	K(Ue, (e) => {
		V(r) ? "error" in V(r).worker ? e(qe, 1) : e(Je, -1) : e(Ke);
	}), j(He), j(Ve);
	var Ye = z(Ve, 2), Xe = I(Ye), Ze = R(z(I(Xe), 4), !0);
	j(Xe);
	var Qe = z(Xe, 2), $e = I(Qe), et = (e) => {
		W(e, ul());
	}, tt = (e) => {
		W(e, dl());
	}, nt = (e) => {
		var t = pl();
		q(t, 21, () => V(O), (e) => e.world, (e, t) => {
			var n = fl(), r = I(n), i = I(r), a = R(i, !0), o = R(z(i, 2), !0);
			j(r);
			var s = z(r, 2), c = I(s), l = z(c, 1, !0);
			j(s), j(n), B(() => {
				G(a, V(t).world), G(o, V(t).endpoint), J(c, 1, `dot ${V(t).dot}`, "svelte-1b89y0"), G(l, V(t).text);
			}), W(e, n);
		}), j(t), W(e, t);
	};
	K($e, (e) => {
		V(r) ? V(O).length === 0 ? e(tt, 1) : e(nt, -1) : e(et);
	}), j(Qe), j(Ye);
	var rt = z(Ye, 2), it = z(I(rt), 2), at = I(it), ot = (e) => {
		var t = ml(), n = z(I(t), 2), i = R(n, !0), a = z(n, 4), o = R(a, !0), s = z(a, 4), c = R(s, !0), l = R(z(s, 4), !0);
		j(t), B(() => {
			G(i, V(r).config_file), G(o, V(r).llm_file), G(c, V(r).state_dir), G(l, V(r).plugin_root);
		}), W(e, t);
	}, st = (e) => {
		W(e, hl());
	};
	K(at, (e) => {
		V(r) ? e(ot) : e(st, -1);
	}), j(it), j(rt), j(Be), B((e, t, n, r, i, a) => {
		ie.disabled = V(g), G(se, `Read ${e ?? ""}`), G(ge, t), G(be, n), xe = J(k, 1, "stage svelte-1b89y0", null, xe, { "is-gate": V(E).status === "ok" && V(E).value > 0 }), Y(A, "href", r), G(Ce, i), G(je, ` ${V(l).status === "ok" && V(l).value === 1 ? "lesson" : "lessons"} queued for your next session`), G(Ze, a);
	}, [
		() => Qs(V(m)),
		() => D(V(a)),
		() => Is(V(u)),
		() => Ns(),
		() => te(V(s), V(d)),
		() => ec(V(r) ? V(r).worlds.length : 0, "world")
	]), H("click", ie, S), H("click", ae, w), H("click", oe, T), W(e, ne), Ge();
}
wr(["click"]);
//#endregion
//#region src/components/Drawer.svelte
var yl = /* @__PURE__ */ U("<div><div class=\"drawer-scrim\" aria-hidden=\"true\"></div> <div class=\"drawer\" role=\"dialog\" aria-modal=\"true\" tabindex=\"-1\"><header class=\"drawer__head\"><h2> </h2> <button class=\"ghost\" aria-label=\"Close\">Close</button></header> <div class=\"drawer__body\"><!></div></div></div>");
function bl(e, t) {
	We(t, !0);
	let n = X(t, "open", 15), r = X(t, "width", 3, "min(44rem, 100vw)"), i = /* @__PURE__ */ P(null), a = null;
	function o() {
		n(!1), t.onclose?.();
	}
	function s(e) {
		return oa.overlayRoot().appendChild(e), { destroy() {
			e.remove();
		} };
	}
	function c(e) {
		n() && e.key === "Escape" && o();
	}
	yn(() => {
		n() ? (a = document.activeElement, dr().then(() => V(i)?.focus())) : a instanceof HTMLElement && (a.focus(), a = null);
	});
	var l = Fr();
	Cr("keydown", $t, c);
	var u = L(l), d = (e) => {
		var n = yl(), a = I(n), c = z(a, 2);
		let l;
		var u = I(c), d = I(u), f = R(d, !0), p = z(d, 2);
		j(u);
		var m = z(u, 2);
		ai(I(m), () => t.children), j(m), j(c), Hi(c, (e) => F(i, e), () => V(i)), j(n), ci(n, (e) => s?.(e)), B(() => {
			Y(c, "aria-label", t.title), l = vi(c, "", l, { width: r() }), G(f, t.title);
		}), H("click", a, o), H("click", p, o), W(e, n);
	};
	K(u, (e) => {
		n() && e(d);
	}), W(e, l), Ge();
}
wr(["click"]);
//#endregion
//#region src/lib/queue.ts
function xl(e) {
	return e === "failed" ? "error-text" : "muted";
}
//#endregion
//#region src/components/QueueBucket.svelte
var Sl = /* @__PURE__ */ U("<button class=\"small\"> </button>"), Cl = /* @__PURE__ */ U("<button class=\"small\">Clear</button>"), wl = /* @__PURE__ */ U("<div class=\"empty\"><strong> </strong> </div>"), Tl = /* @__PURE__ */ U("<div> </div>"), El = /* @__PURE__ */ U("<div class=\"queue-row-actions\"><button class=\"small\">Skip session</button></div>"), Dl = /* @__PURE__ */ U("<li><button class=\"queue-row\" type=\"button\"><div class=\"row__title\"><span class=\"mono\"> </span> <span class=\"chip\"> </span></div> <div class=\"queue-entry-cwd muted\"> </div> <div class=\"meta\"><span> </span> <span> </span> <span> </span></div> <!></button> <!></li>"), Ol = /* @__PURE__ */ U("<ul class=\"list scroll-list queue-list\"></ul>"), kl = /* @__PURE__ */ U("<div class=\"panel\"><div class=\"panel__head\"><h3> </h3> <span><strong> </strong></span> <span class=\"spacer\"></span> <!> <!></div> <div class=\"panel__body\"><!></div></div>");
function Al(e, t) {
	We(t, !0);
	let n = X(t, "skippable", 3, !1), r = X(t, "hiddenCount", 3, 0), i = /* @__PURE__ */ M(() => t.name.charAt(0).toUpperCase() + t.name.slice(1)), a = {
		pending: {
			title: "No sessions waiting.",
			body: "The hook queues a session when it ends or goes idle."
		},
		done: {
			title: "No sessions reflected yet.",
			body: "Sessions land here once the worker finishes reflecting on them."
		},
		failed: {
			title: "No failed sessions.",
			body: "A session lands here if reflection errors out."
		}
	}, o = /* @__PURE__ */ M(() => a[t.name] ?? {
		title: "Nothing here.",
		body: ""
	});
	var s = kl(), c = I(s), l = I(c), u = R(l, !0), d = z(l, 2), f = R(I(d), !0);
	j(d);
	var p = z(d, 4), m = (e) => {
		var n = Sl(), i = R(n);
		B(() => G(i, `Show hidden (${r() ?? ""})`)), H("click", n, function(...e) {
			t.onShowHidden?.apply(this, e);
		}), W(e, n);
	};
	K(p, (e) => {
		r() > 0 && e(m);
	});
	var h = z(p, 2), g = (e) => {
		var n = Cl();
		B(() => n.disabled = t.entries.length === 0), H("click", n, function(...e) {
			t.onClear?.apply(this, e);
		}), W(e, n);
	};
	K(h, (e) => {
		t.onClear && e(g);
	}), j(c);
	var _ = z(c, 2), v = I(_), y = (e) => {
		var t = wl(), n = I(t), r = R(n, !0), i = z(n);
		j(t), B(() => {
			G(r, V(o).title), G(i, ` ${V(o).body ?? ""}`);
		}), W(e, t);
	}, b = (e) => {
		var r = Ol();
		q(r, 21, () => t.entries, (e) => e.session_id, (e, r) => {
			var i = Dl(), a = I(i), o = I(a), s = I(o), c = R(s, !0), l = R(z(s, 2), !0);
			j(o);
			var u = z(o, 2), d = R(u, !0), f = z(u, 2), p = I(f), m = R(p, !0), h = z(p, 2), g = R(h, !0), _ = R(z(h, 2));
			j(f);
			var v = z(f, 2), y = (e) => {
				var n = Tl(), i = R(n, !0);
				B((e) => {
					J(n, 1, e), G(i, V(r).result);
				}, [() => di(xl(t.name))]), W(e, n);
			};
			K(v, (e) => {
				V(r).result && e(y);
			}), j(a);
			var b = z(a, 2), x = (e) => {
				var n = El();
				H("click", R(n), () => t.onSkip?.(V(r).session_id)), W(e, n);
			};
			K(b, (e) => {
				n() && e(x);
			}), j(i), B((e, t, n) => {
				G(c, V(r).session_id), G(l, V(r).world), G(d, V(r).cwd), G(m, e), G(g, t), G(_, `last stop ${n ?? ""}`);
			}, [
				() => ec(V(r).stops, "stop"),
				() => ec(V(r).tool_uses, "tool use"),
				() => Qs(V(r).last_stop)
			]), H("click", a, () => t.onOpen?.(V(r))), W(e, i);
		}), j(r), W(e, r);
	};
	K(v, (e) => {
		t.entries.length === 0 ? e(y) : e(b, -1);
	}), j(_), j(s), B(() => {
		G(u, V(i)), J(d, 1, di(t.name === "failed" && t.entries.length > 0 ? "chip err" : "chip")), G(f, t.entries.length);
	}), W(e, s), Ge();
}
wr(["click"]);
//#endregion
//#region src/panes/Queue.svelte
var jl = /* @__PURE__ */ U("<p class=\"error-text queue-status-error\"> </p>"), Ml = /* @__PURE__ */ U("<p class=\"error-text\"> </p>"), Nl = /* @__PURE__ */ U("<p class=\"muted\">Loading session preview.</p>"), Pl = /* @__PURE__ */ U("<p class=\"muted\">No reflection links found.</p>"), Fl = /* @__PURE__ */ U("<li><a class=\"mono\"> </a></li>"), Il = /* @__PURE__ */ U("<ul class=\"list\"></ul>"), Ll = /* @__PURE__ */ U("<p class=\"muted\"> </p>"), Rl = /* @__PURE__ */ U("<p class=\"muted\">No transcript messages found.</p>"), zl = /* @__PURE__ */ U("<span> </span>"), Bl = /* @__PURE__ */ U("<li><div class=\"meta\"><span class=\"chip\"> </span> <!></div> <pre> </pre></li>"), Vl = /* @__PURE__ */ U("<ul class=\"list transcript-list\"></ul>"), Hl = /* @__PURE__ */ U("<dl class=\"kv queue-detail\"><dt>Session id</dt><dd> </dd> <dt>World</dt><dd> </dd> <dt>Directory</dt><dd> </dd> <dt>Stops</dt><dd> </dd> <dt>Tool uses</dt><dd> </dd> <dt>Attempts</dt><dd> </dd> <dt>First stop</dt><dd> </dd> <dt>Last stop</dt><dd> </dd> <dt>Result</dt><dd> </dd></dl> <section class=\"queue-preview-section\"><h3>Reflections</h3> <!></section> <section class=\"queue-preview-section\"><h3>Transcript excerpt</h3> <!></section>", 1), Ul = /* @__PURE__ */ U("<p class=\"muted\">Choose a queue entry to inspect it.</p>"), Wl = /* @__PURE__ */ U("<div class=\"toolbar queue-toolbar\"><span class=\"toolbar__spacer\"></span> <span class=\"queue-updated\"> </span></div> <div class=\"card\"><!> <!></div> <!> <!> <div class=\"grid\"><!> <!></div> <!>", 1);
function Gl(e, t) {
	We(t, !0);
	let n = {
		pending: [],
		done: [],
		failed: [],
		hidden: {
			done: 0,
			failed: 0
		},
		cleared: {
			done: null,
			failed: null
		}
	}, r = /* @__PURE__ */ P(null), i = /* @__PURE__ */ P(null), a = /* @__PURE__ */ P(Xt(n)), o = /* @__PURE__ */ P(null), s = /* @__PURE__ */ P(null), c = null, l = null, u = /* @__PURE__ */ P(!1), d = /* @__PURE__ */ P(null), f = /* @__PURE__ */ P(null), p = /* @__PURE__ */ P(!1), m = /* @__PURE__ */ P(null), h = /* @__PURE__ */ M(() => V(d) ? `Session ${V(d).session_id}` : "Session preview");
	async function g() {
		try {
			F(r, await Z("worker.status", {}), !0), F(i, null);
		} catch (e) {
			F(i, e.message, !0);
		}
	}
	async function _() {
		try {
			F(a, await Z("queue.list", {}), !0), F(s, (/* @__PURE__ */ new Date()).toISOString(), !0), F(o, null);
		} catch (e) {
			F(o, e.message, !0);
		}
	}
	async function v() {
		await Promise.all([g(), _()]);
	}
	async function y(e) {
		try {
			await Z("queue.skip", { session_id: e }), $(`Skipped ${e}`, "ok"), await _();
		} catch (e) {
			$(`Could not skip: ${e.message}`);
		}
	}
	async function b(e) {
		let t = V(a)[e].length;
		if (window.confirm(`Hide ${t} ${e} sessions? You can show them again.`)) try {
			await Z("queue.clear", { bucket: e }), $(`${e} sessions hidden`, "ok"), await _();
		} catch (t) {
			$(`Could not clear ${e}: ${t.message}`);
		}
	}
	async function x(e) {
		try {
			await Z("queue.unclear", { bucket: e }), $(`Hidden ${e} sessions restored`, "ok"), await _();
		} catch (t) {
			$(`Could not restore hidden ${e} sessions: ${t.message}`);
		}
	}
	async function S(e) {
		F(d, e, !0), F(f, null), F(m, null), F(p, !0), F(u, !0);
		try {
			let t = await Z("queue.detail", { session_id: e.session_id });
			V(d)?.session_id === e.session_id && F(f, t, !0);
		} catch (t) {
			V(d)?.session_id === e.session_id && F(m, t.message, !0);
		} finally {
			V(d)?.session_id === e.session_id && F(p, !1);
		}
	}
	Ui(() => {
		v(), c = setInterval(g, 5e3), l = setInterval(_, 1e4);
	}), Wi(() => {
		c && clearInterval(c), l && clearInterval(l);
	});
	var C = Wl(), w = L(C), T = R(z(I(w), 2));
	j(w);
	var E = z(w, 2), ee = I(E);
	kc(ee, {
		get status() {
			return V(r);
		},
		compact: !0
	});
	var te = z(ee, 2), D = (e) => {
		var t = jl(), n = R(t);
		B(() => G(n, `Could not load worker status: ${V(i) ?? ""}`)), W(e, t);
	};
	K(te, (e) => {
		V(i) && e(D);
	}), j(E);
	var O = z(E, 2), ne = (e) => {
		var t = Ml(), n = R(t);
		B(() => G(n, `Could not load queue: ${V(o) ?? ""}`)), W(e, t);
	};
	K(O, (e) => {
		V(o) && e(ne);
	});
	var re = z(O, 2);
	Al(re, {
		name: "pending",
		get entries() {
			return V(a).pending;
		},
		skippable: !0,
		onSkip: y,
		onOpen: S
	});
	var ie = z(re, 2), ae = I(ie);
	Al(ae, {
		name: "done",
		get entries() {
			return V(a).done;
		},
		onOpen: S,
		onClear: () => b("done"),
		get hiddenCount() {
			return V(a).hidden.done;
		},
		onShowHidden: () => x("done")
	}), Al(z(ae, 2), {
		name: "failed",
		get entries() {
			return V(a).failed;
		},
		onOpen: S,
		onClear: () => b("failed"),
		get hiddenCount() {
			return V(a).hidden.failed;
		},
		onShowHidden: () => x("failed")
	}), j(ie), bl(z(ie, 2), {
		get title() {
			return V(h);
		},
		get open() {
			return V(u);
		},
		set open(e) {
			F(u, e, !0);
		},
		children: (e, t) => {
			var n = Fr(), r = L(n), i = (e) => {
				W(e, Nl());
			}, a = (e) => {
				var t = Ml(), n = R(t);
				B(() => G(n, `Could not load this session: ${V(m) ?? ""}`)), W(e, t);
			}, o = (e) => {
				var t = Hl(), n = L(t), r = z(I(n)), i = R(r, !0), a = z(r, 3), o = R(a, !0), s = z(a, 3), c = R(s, !0), l = z(s, 3), u = R(l, !0), d = z(l, 3), p = R(d, !0), m = z(d, 3), h = R(m, !0), g = z(m, 3), _ = R(g, !0), v = z(g, 3), y = R(v, !0), b = R(z(v, 3), !0);
				j(n);
				var x = z(n, 2), S = z(I(x), 2), C = (e) => {
					W(e, Pl());
				}, w = (e) => {
					var t = Il();
					q(t, 20, () => V(f).reflection_ids, (e) => e, (e, t) => {
						var n = Fl(), r = I(n), i = R(r, !0);
						j(n), B(() => {
							Y(r, "href", `#/reflections/${t}`), G(i, t);
						}), W(e, n);
					}), j(t), W(e, t);
				};
				K(S, (e) => {
					V(f).reflection_ids.length === 0 ? e(C) : e(w, -1);
				}), j(x);
				var T = z(x, 2), E = z(I(T), 2), ee = (e) => {
					var t = Ll(), n = R(t, !0);
					B(() => G(n, V(f).transcript_reason ?? "Transcript unavailable.")), W(e, t);
				}, te = (e) => {
					W(e, Rl());
				}, D = (e) => {
					var t = Vl();
					q(t, 23, () => V(f).transcript, (e, t) => `${e.ts ?? t}:${e.role}`, (e, t) => {
						var n = Bl(), r = I(n), i = I(r), a = R(i, !0), o = z(i, 2), s = (e) => {
							var n = zl(), r = R(n, !0);
							B((e) => G(r, e), [() => Qs(V(t).ts)]), W(e, n);
						};
						K(o, (e) => {
							V(t).ts && e(s);
						}), j(r);
						var c = R(z(r, 2), !0);
						j(n), B(() => {
							G(a, V(t).role), G(c, V(t).text);
						}), W(e, n);
					}), j(t), W(e, t);
				};
				K(E, (e) => {
					V(f).transcript === null ? e(ee) : V(f).transcript.length === 0 ? e(te, 1) : e(D, -1);
				}), j(T), B((e, t) => {
					G(i, V(f).entry.session_id), G(o, V(f).entry.world), G(c, V(f).entry.cwd), G(u, V(f).entry.stops), G(p, V(f).entry.tool_uses), G(h, V(f).entry.attempts), G(_, e), G(y, t), G(b, V(f).entry.result ?? "None");
				}, [() => Qs(V(f).entry.first_stop), () => Qs(V(f).entry.last_stop)]), W(e, t);
			}, s = (e) => {
				W(e, Ul());
			};
			K(r, (e) => {
				V(p) ? e(i) : V(m) ? e(a, 1) : V(f) ? e(o, 2) : e(s, -1);
			}), W(e, n);
		},
		$$slots: { default: !0 }
	}), B((e) => G(T, `Updated ${e ?? ""}`), [() => V(s) ? new Date(V(s)).toLocaleTimeString() : "not yet"]), W(e, C), Ge();
}
//#endregion
//#region src/lib/reflections.ts
var Kl = [
	"Jan",
	"Feb",
	"Mar",
	"Apr",
	"May",
	"Jun",
	"Jul",
	"Aug",
	"Sep",
	"Oct",
	"Nov",
	"Dec"
], ql = 864e5;
function Jl(e) {
	return `${e.getFullYear()}-${String(e.getMonth() + 1).padStart(2, "0")}-${String(e.getDate()).padStart(2, "0")}`;
}
function Yl(e, t, n) {
	return e === Jl(n) ? "Today" : e === Jl(/* @__PURE__ */ new Date(n.getTime() - ql)) ? "Yesterday" : `${t.getDate()} ${Kl[t.getMonth()]}`;
}
function Xl(e, t = /* @__PURE__ */ new Date()) {
	let n = [], r = /* @__PURE__ */ new Map(), i = /* @__PURE__ */ new Map();
	for (let t of e) {
		let e = new Date(t.created), a = Number.isNaN(e.getTime()) ? "unknown" : Jl(e);
		r.has(a) || (r.set(a, []), n.push(a), i.set(a, e)), r.get(a).push(t);
	}
	return n.map((e) => ({
		day: e,
		label: e === "unknown" ? "Unknown date" : Yl(e, i.get(e), t),
		items: r.get(e)
	}));
}
function Zl(e) {
	return e.created_at ?? e.created;
}
function Ql(e) {
	let t = /* @__PURE__ */ new Map();
	for (let n of e) t.set(n.pattern, (t.get(n.pattern) ?? 0) + 1);
	return [...t.entries()].map(([e, t]) => ({
		pattern: e,
		count: t
	})).sort((e, t) => t.count - e.count || e.pattern.localeCompare(t.pattern));
}
function $l(e, t) {
	return new Set(Ql(e).slice(0, t).map((e) => e.pattern));
}
var eu = "Other patterns", tu = {
	staged: "Staged",
	promoted: "Accepted",
	rejected: "Rejected",
	retired: "Retired"
};
function nu(e, t, n, r = []) {
	let i = r.find((t) => t.pattern === e);
	if (i) return i.status === "retired" ? "Retirement staged" : "Staged";
	let a = t.find((t) => t.pattern === e);
	if (a) return tu[a.status] ?? a.status;
	let o = n.find((t) => t.pattern === e);
	return !o || o.action === "below-threshold" ? "Below threshold" : "No proposal yet";
}
function ru(e, t, n, r, i = []) {
	let a = Ql(e), o = a.slice(0, r), s = a.slice(r), c = o.map((e) => ({
		source: e.pattern,
		target: nu(e.pattern, t, n, i),
		value: e.count
	})), l = /* @__PURE__ */ new Map();
	for (let e of s) {
		let r = nu(e.pattern, t, n, i);
		l.set(r, (l.get(r) ?? 0) + e.count);
	}
	for (let [e, t] of l) c.push({
		source: eu,
		target: e,
		value: t
	});
	return c;
}
function iu(e) {
	let t = [];
	for (let n of e.split(/\n(?=## )/)) {
		let e = /^## ([^\n]+)\n?([\s\S]*)$/.exec(n.trim());
		e && t.push({
			heading: e[1].trim(),
			text: e[2].trim()
		});
	}
	return t;
}
//#endregion
//#region src/lib/markdown.ts
function au(e) {
	let t = e || "", n = t.split("\n");
	if (n[0]?.trim() !== "---") return {
		frontMatter: null,
		body: t
	};
	let r = -1;
	for (let e = 1; e < n.length; e++) if (n[e].trim() === "---") {
		r = e;
		break;
	}
	return r === -1 ? {
		frontMatter: null,
		body: t
	} : {
		frontMatter: n.slice(1, r).join("\n"),
		body: n.slice(r + 1).join("\n").replace(/^\n+/, "")
	};
}
function ou(e) {
	let t = [], n = (e || "").split("\n"), r = 0, i = null;
	function a() {
		i &&= (t.push({
			type: "list",
			items: i
		}), null);
	}
	for (; r < n.length;) {
		let e = n[r], o = e.match(/^(#{1,6})\s+(.*)$/);
		if (o) {
			a();
			let e = Math.min(o[1].length, 3);
			t.push({
				type: "heading",
				level: e,
				text: o[2]
			}), r++;
			continue;
		}
		if (e.startsWith("```")) {
			a();
			let e = [];
			for (r++; r < n.length && !n[r].startsWith("```");) e.push(n[r]), r++;
			r++, t.push({
				type: "code",
				text: e.join("\n")
			});
			continue;
		}
		let s = e.match(/^[-*]\s+(.*)$/);
		if (s) {
			i ||= [], i.push(s[1]), r++;
			continue;
		}
		if (a(), e.trim() === "") {
			r++;
			continue;
		}
		t.push({
			type: "paragraph",
			text: e
		}), r++;
	}
	return a(), t;
}
function su(e) {
	return (e || "").split("\n").map((e) => ({
		text: e,
		cls: e.startsWith("+") ? "add" : e.startsWith("-") ? "del" : e.startsWith("@@") ? "hunk" : ""
	}));
}
//#endregion
//#region src/components/MarkdownBody.svelte
var cu = /* @__PURE__ */ U("<pre class=\"front-matter svelte-pzu6df\"><code> </code></pre>"), lu = /* @__PURE__ */ U("<h1 class=\"svelte-pzu6df\"> </h1>"), uu = /* @__PURE__ */ U("<h2 class=\"svelte-pzu6df\"> </h2>"), du = /* @__PURE__ */ U("<h3 class=\"svelte-pzu6df\"> </h3>"), fu = /* @__PURE__ */ U("<pre class=\"svelte-pzu6df\"><code> </code></pre>"), pu = /* @__PURE__ */ U("<li> </li>"), mu = /* @__PURE__ */ U("<ul class=\"svelte-pzu6df\"></ul>"), hu = /* @__PURE__ */ U("<p class=\"svelte-pzu6df\"> </p>"), gu = /* @__PURE__ */ U("<div class=\"body-doc svelte-pzu6df\"><!> <!></div>"), _u = {
	hash: "svelte-pzu6df",
	code: "\n  /* body-doc lands inside a panel__body or a card with its own top/bottom\n     margin trim; without this, the first heading still carries its 1rem\n     top margin and looks like a gap above the content. */.body-doc.svelte-pzu6df > :where(.svelte-pzu6df):first-child {margin-top:0;}.body-doc.svelte-pzu6df > :where(.svelte-pzu6df):last-child {margin-bottom:0;}.front-matter.svelte-pzu6df {margin:0 0 1rem;padding:0.6rem 0.75rem;border:1px solid var(--border);border-radius:var(--r-md);background:var(--panel);font-family:var(--font-mono);font-size:var(--fs-sm);white-space:pre-wrap;overflow-wrap:anywhere;}"
};
function vu(e, t) {
	We(t, !0), si(e, _u);
	let n = X(t, "text", 3, ""), r = /* @__PURE__ */ M(() => au(n())), i = /* @__PURE__ */ M(() => ou(V(r).body));
	var a = gu(), o = I(a), s = (e) => {
		var t = cu(), n = R(I(t), !0);
		j(t), B(() => G(n, V(r).frontMatter)), W(e, t);
	};
	K(o, (e) => {
		V(r).frontMatter !== null && e(s);
	}), q(z(o, 2), 17, () => V(i), Yr, (e, t) => {
		var n = Fr(), r = L(n), i = (e) => {
			var n = Fr(), r = L(n), i = (e) => {
				var n = lu(), r = R(n, !0);
				B(() => G(r, V(t).text)), W(e, n);
			}, a = (e) => {
				var n = uu(), r = R(n, !0);
				B(() => G(r, V(t).text)), W(e, n);
			}, o = (e) => {
				var n = du(), r = R(n, !0);
				B(() => G(r, V(t).text)), W(e, n);
			};
			K(r, (e) => {
				V(t).level === 1 ? e(i) : V(t).level === 2 ? e(a, 1) : e(o, -1);
			}), W(e, n);
		}, a = (e) => {
			var n = fu(), r = R(I(n), !0);
			j(n), B(() => G(r, V(t).text)), W(e, n);
		}, o = (e) => {
			var n = mu();
			q(n, 21, () => V(t).items, Yr, (e, t) => {
				var n = pu(), r = R(n, !0);
				B(() => G(r, V(t))), W(e, n);
			}), j(n), W(e, n);
		}, s = (e) => {
			var n = hu(), r = R(n, !0);
			B(() => G(r, V(t).text)), W(e, n);
		};
		K(r, (e) => {
			V(t).type === "heading" ? e(i) : V(t).type === "code" ? e(a, 1) : V(t).type === "list" ? e(o, 2) : e(s, -1);
		}), W(e, n);
	}), j(a), W(e, a), Ge();
}
//#endregion
//#region src/lib/sankey.ts
function yu(e, t) {
	let n = /* @__PURE__ */ new Set();
	for (let r of e) n.add(r[t]);
	return [...n];
}
function bu(e, t, n) {
	let r = new Map(t.map((e) => [e, 0]));
	for (let t of e) r.set(t[n], (r.get(t[n]) ?? 0) + t.value);
	return r;
}
function xu(e) {
	let t = [], n = /* @__PURE__ */ new Map();
	for (let r of e) {
		let e = `${r.source}\u0000${r.target}`, i = n.get(e);
		i ? i.value += r.value : (n.set(e, { ...r }), t.push(e));
	}
	return t.map((e) => n.get(e));
}
function Su(e, t, n, r, i, a) {
	let o = (e + r) / 2;
	return `M${e},${t} C${o},${t} ${o},${i} ${r},${i} L${r},${a} C${o},${a} ${o},${n} ${e},${n} Z`;
}
function Cu(e, t, n, r) {
	let i = [];
	for (let [r, a] of e.entries()) {
		let e = r === 0 ? n : i[r - 1] + t;
		i.push(Math.max(a, e));
	}
	for (let e = i.length - 1; e >= 0; e--) {
		let a = e === i.length - 1 ? r : i[e + 1] - t;
		i[e] = Math.max(Math.min(i[e], a), n);
	}
	return i;
}
function wu(e, t) {
	if (e.length === 0) return {
		nodes: [],
		links: []
	};
	let n = xu(e), r = yu(n, "source"), i = yu(n, "target"), a = bu(n, r, "source"), o = bu(n, i, "target"), s = n.reduce((e, t) => e + t.value, 0), c = (e) => Math.max(t.height - t.gap * Math.max(e - 1, 0), 0), l = s > 0 ? Math.min(c(r.length), c(i.length)) / s : 0, u = [], d = /* @__PURE__ */ new Map();
	function f(e, n, r, i) {
		let a = 0;
		for (let o of e) {
			let e = n.get(o) ?? 0, s = e * l, c = {
				id: o,
				column: r,
				x: i,
				y: a,
				width: t.nodeWidth,
				height: s,
				value: e
			};
			u.push(c), d.set(`${r}:${o}`, c), a += s + t.gap;
		}
	}
	f(r, a, 0, 0), f(i, o, 1, t.width - t.nodeWidth);
	let p = new Map(r.map((e) => [e, d.get(`0:${e}`).y])), m = new Map(i.map((e) => [e, d.get(`1:${e}`).y]));
	return {
		nodes: u,
		links: n.map((e) => {
			let n = e.value * l, r = p.get(e.source) ?? 0, i = r + n;
			p.set(e.source, i);
			let a = m.get(e.target) ?? 0, o = a + n;
			m.set(e.target, o);
			let s = d.get(`0:${e.source}`).x + t.nodeWidth, c = d.get(`1:${e.target}`).x;
			return {
				source: e.source,
				target: e.target,
				value: e.value,
				path: Su(s, r, i, c, a, o),
				sourceY0: r,
				sourceY1: i,
				targetY0: a,
				targetY1: o
			};
		})
	};
}
//#endregion
//#region src/components/charts/Sankey.svelte
var Tu = /* @__PURE__ */ U("<div class=\"chart__empty\">No reflections yet</div>"), Eu = /* @__PURE__ */ Nr("<path role=\"presentation\"></path>"), Du = /* @__PURE__ */ Nr("<g role=\"presentation\"><rect class=\"sankey__hit svelte-9kndtb\"></rect><rect class=\"sankey__bar svelte-9kndtb\" role=\"button\" tabindex=\"0\"></rect><text class=\"svelte-9kndtb\"> <tspan class=\"sankey__count svelte-9kndtb\"> </tspan></text></g>"), Ou = /* @__PURE__ */ U("<li class=\"svelte-9kndtb\"><span class=\"sankey__tooltip-name svelte-9kndtb\"> </span><span class=\"sankey__tooltip-num svelte-9kndtb\"> </span></li>"), ku = /* @__PURE__ */ U("<div class=\"sankey__tooltip-more svelte-9kndtb\"> </div>"), Au = /* @__PURE__ */ U("<div class=\"sankey__tooltip-title svelte-9kndtb\"> </div> <div class=\"sankey__tooltip-meta svelte-9kndtb\"><strong class=\"svelte-9kndtb\"> </strong> <span class=\"svelte-9kndtb\"> </span></div> <div class=\"sankey__tooltip-label svelte-9kndtb\"> </div> <ul class=\"svelte-9kndtb\"></ul> <!> <div class=\"sankey__tooltip-hint svelte-9kndtb\">Click to filter the list</div>", 1), ju = /* @__PURE__ */ U("<div class=\"sankey__tooltip-title svelte-9kndtb\"> </div> <div class=\"sankey__tooltip-sub svelte-9kndtb\"> </div> <div class=\"sankey__tooltip-meta svelte-9kndtb\"><strong class=\"svelte-9kndtb\"> </strong> <span class=\"svelte-9kndtb\"> </span></div>", 1), Mu = /* @__PURE__ */ U("<div class=\"sankey__tooltip svelte-9kndtb\" aria-hidden=\"true\"><!></div>"), Nu = /* @__PURE__ */ U("<div class=\"sankey__plot svelte-9kndtb\"><svg class=\"chart__svg sankey__svg svelte-9kndtb\" role=\"presentation\"><g><!><!></g></svg> <!></div> <p class=\"sankey__hint muted svelte-9kndtb\"> </p>", 1), Pu = /* @__PURE__ */ U("<figure class=\"chart sankey\" role=\"img\"><figcaption class=\"chart__title\">Pattern to proposal outcome</figcaption> <!></figure>"), Fu = {
	hash: "svelte-9kndtb",
	code: "\n  /* sankey */.sankey__plot.svelte-9kndtb {position:relative;}.sankey__svg.svelte-9kndtb {height:auto;font-size:12px;}.sankey__link.svelte-9kndtb {fill:var(--accent);fill-opacity:0.28;\n    /* A hairline stroke keeps a one-reflection ribbon visible. */stroke:var(--accent);stroke-opacity:0.35;stroke-width:0.75;transition:fill-opacity 0.12s ease,\n      stroke-opacity 0.12s ease;}.sankey__link.dimmed.svelte-9kndtb {fill-opacity:0.06;stroke-opacity:0.1;}.sankey__link.faded.svelte-9kndtb {fill-opacity:0.1;stroke-opacity:0.12;}.sankey__link.active.svelte-9kndtb {fill-opacity:0.55;stroke-opacity:0.8;}.sankey__hit.svelte-9kndtb {fill:transparent;cursor:pointer;}.sankey__bar.svelte-9kndtb {fill:var(--accent);cursor:pointer;transition:opacity 0.12s ease;}.sankey__node.dimmed.svelte-9kndtb .sankey__bar:where(.svelte-9kndtb) {opacity:0.3;}.sankey__bar.svelte-9kndtb:focus-visible {outline:2px solid var(--accent);outline-offset:2px;}.sankey__node.svelte-9kndtb text:where(.svelte-9kndtb) {fill:var(--fg-soft);dominant-baseline:middle;cursor:pointer;}.sankey__node.dimmed.svelte-9kndtb text:where(.svelte-9kndtb) {fill:var(--muted);}.sankey__node.hovered.svelte-9kndtb text:where(.svelte-9kndtb) {fill:var(--fg);}.sankey__count.svelte-9kndtb {fill:var(--muted);font-variant-numeric:tabular-nums;}.sankey__tooltip.svelte-9kndtb {position:absolute;z-index:5;padding:0.55rem 0.7rem;border:1px solid var(--border-strong);border-radius:var(--r-md);background:var(--surface);box-shadow:0 6px 20px rgb(0 0 0 / 0.3);font-size:var(--fs-xs);color:var(--fg-soft);pointer-events:none;}.sankey__tooltip-title.svelte-9kndtb {color:var(--fg);font-weight:600;overflow-wrap:anywhere;}.sankey__tooltip-sub.svelte-9kndtb {color:var(--muted);}.sankey__tooltip-meta.svelte-9kndtb {display:flex;gap:0.5rem;align-items:baseline;margin-top:0.3rem;font-variant-numeric:tabular-nums;}.sankey__tooltip-meta.svelte-9kndtb strong:where(.svelte-9kndtb) {color:var(--fg);}.sankey__tooltip-meta.svelte-9kndtb span:where(.svelte-9kndtb) {color:var(--muted);}.sankey__tooltip-label.svelte-9kndtb {margin-top:0.45rem;color:var(--muted);text-transform:uppercase;letter-spacing:0.04em;font-size:0.68rem;}.sankey__tooltip.svelte-9kndtb ul:where(.svelte-9kndtb) {margin:0.2rem 0 0;padding:0;list-style:none;}.sankey__tooltip.svelte-9kndtb li:where(.svelte-9kndtb) {display:flex;justify-content:space-between;gap:0.6rem;}.sankey__tooltip-name.svelte-9kndtb {min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}.sankey__tooltip-num.svelte-9kndtb {flex:none;color:var(--muted);font-variant-numeric:tabular-nums;}.sankey__tooltip-more.svelte-9kndtb,\n  .sankey__tooltip-hint.svelte-9kndtb {margin-top:0.3rem;color:var(--muted);}.sankey__hint.svelte-9kndtb {margin:0.6rem 0 0;font-size:var(--fs-xs);}"
};
function Iu(e, t) {
	We(t, !0), si(e, Fu);
	let n = X(t, "selectedPattern", 3, null), r = X(t, "selectedOutcome", 3, null), i = X(t, "height", 3, 280), a = /* @__PURE__ */ P(0), o = /* @__PURE__ */ M(() => V(a) > 0 ? V(a) : 900), s = /* @__PURE__ */ M(() => Math.max(V(o) - 240 - 170, 120));
	function c(e) {
		return e.length > 27 ? `${e.slice(0, 26)}…` : e;
	}
	let l = /* @__PURE__ */ M(() => new Set(t.flows.map((e) => e.source)).size), u = /* @__PURE__ */ M(() => new Set(t.flows.map((e) => e.target)).size), d = /* @__PURE__ */ M(() => Math.max(i(), Math.max(V(l), V(u)) * 17 + 20)), f = /* @__PURE__ */ M(() => V(d) - 20), p = /* @__PURE__ */ M(() => {
		let e = Math.max(V(l), V(u), 1);
		return Math.max(Math.min(14, (V(f) - e) / e), 2);
	}), m = /* @__PURE__ */ M(() => wu(t.flows, {
		width: V(s),
		height: V(f),
		nodeWidth: 10,
		gap: V(p)
	})), h = /* @__PURE__ */ M(() => t.flows.reduce((e, t) => e + t.value, 0));
	function g(e) {
		return `${e.column}:${e.id}`;
	}
	function _(e) {
		return `${e.source}\u0000${e.target}`;
	}
	let v = /* @__PURE__ */ M(() => {
		let e = /* @__PURE__ */ new Map();
		for (let t of [0, 1]) {
			let n = V(m).nodes.filter((e) => e.column === t), r = Cu(n.map((e) => e.y + e.height / 2), 17, 17 / 2 - 10, V(f) + 10 - 17 / 2);
			n.forEach((t, n) => e.set(g(t), r[n]));
		}
		return e;
	}), y = /* @__PURE__ */ P(null), b = /* @__PURE__ */ P(null);
	function x(e) {
		let t = V(b)?.getBoundingClientRect();
		return t ? {
			x: e.clientX - t.left,
			y: e.clientY - t.top
		} : {
			x: 0,
			y: 0
		};
	}
	function S(e, t) {
		F(y, {
			kind: "node",
			node: e,
			...x(t)
		}, !0);
	}
	function C(e, t) {
		F(y, {
			kind: "link",
			link: e,
			...x(t)
		}, !0);
	}
	function w(e) {
		let t = 240 + e.x + (e.column === 0 ? e.width + 8 : -8);
		F(y, {
			kind: "node",
			node: e,
			x: t,
			y: 10 + e.y + e.height / 2
		}, !0);
	}
	function T() {
		F(y, null);
	}
	let E = /* @__PURE__ */ M(() => V(y) ? `left:${V(y).x + 16 + 260 > V(o) ? Math.max(V(y).x - 16 - 260, 0) : V(y).x + 16}px;top:${Math.min(Math.max(V(y).y - 20, 0), Math.max(V(d) - 140, 0))}px;width:260px` : "");
	function ee(e) {
		return V(y) ? V(y).kind === "link" ? _(V(y).link) === _(e) : V(y).node.column === 0 ? e.source === V(y).node.id : e.target === V(y).node.id : !1;
	}
	function te(e, t) {
		return n() ? t === 0 && e !== n() : r() ? t === 1 && e !== r() : !1;
	}
	function D(e, t) {
		return n() ? e !== n() : r() ? t !== r() : !1;
	}
	function O(e) {
		e.column === 0 ? t.onSelectPattern?.(e.id) : t.onSelectOutcome?.(e.id);
	}
	function ne(e) {
		return `${e} reflection${e === 1 ? "" : "s"}`;
	}
	function re(e, t) {
		if (t <= 0) return "0%";
		let n = e / t * 100;
		return n > 0 && n < 1 ? "<1%" : `${Math.round(n)}%`;
	}
	let ie = /* @__PURE__ */ M(() => {
		if (V(y)?.kind !== "node") return [];
		let e = V(y).node;
		return V(m).links.filter((t) => e.column === 0 ? t.source === e.id : t.target === e.id).map((t) => ({
			id: e.column === 0 ? t.target : t.source,
			value: t.value
		})).sort((e, t) => t.value - e.value);
	});
	var ae = Pu(), oe = z(I(ae), 2), se = (e) => {
		W(e, Tu());
	}, ce = (e) => {
		var t = Nu(), n = L(t), r = I(n), i = I(r);
		Y(i, "transform", "translate(240, 10)");
		var s = I(i);
		q(s, 17, () => V(m).links, (e) => _(e), (e, t) => {
			var n = Eu();
			let r;
			B((e, i, a) => {
				r = J(n, 0, "sankey__link svelte-9kndtb", null, r, {
					dimmed: e,
					active: i,
					faded: a
				}), Y(n, "d", V(t).path);
			}, [
				() => D(V(t).source, V(t).target),
				() => ee(V(t)),
				() => V(y) !== null && !ee(V(t))
			]), Cr("pointerenter", n, (e) => C(V(t), e)), H("pointermove", n, (e) => C(V(t), e)), W(e, n);
		}), q(z(s), 17, () => V(m).nodes, (e) => g(e), (e, t) => {
			let n = /* @__PURE__ */ M(() => V(v).get(g(V(t))) ?? V(t).y + V(t).height / 2);
			var r = Du();
			let i;
			var a = I(r);
			Y(a, "height", 17);
			var o = z(a), s = z(o), l = I(s), u = R(z(l), !0);
			j(s), j(r), B((e, c, d, f, p) => {
				i = J(r, 0, "sankey__node svelte-9kndtb", null, i, {
					dimmed: e,
					hovered: c
				}), Y(a, "x", V(t).column === 0 ? -240 : V(t).x + V(t).width), Y(a, "y", V(n) - 17 / 2), Y(a, "width", V(t).column === 0 ? 240 : 170), Y(o, "x", V(t).x), Y(o, "y", V(t).y), Y(o, "width", V(t).width), Y(o, "height", d), Y(o, "aria-label", f), Y(s, "x", V(t).column === 0 ? V(t).x - 8 : V(t).x + V(t).width + 8), Y(s, "y", V(n)), Y(s, "text-anchor", V(t).column === 0 ? "end" : "start"), G(l, `${p ?? ""} `), G(u, V(t).value);
			}, [
				() => te(V(t).id, V(t).column),
				() => V(y)?.kind === "node" && g(V(y).node) === g(V(t)),
				() => Math.max(V(t).height, 2),
				() => `${V(t).id}: ${ne(V(t).value)}`,
				() => c(V(t).id)
			]), Cr("pointerenter", r, (e) => S(V(t), e)), H("pointermove", r, (e) => S(V(t), e)), H("click", r, () => O(V(t))), Cr("focus", o, () => w(V(t))), Cr("blur", o, T), H("keydown", o, (e) => {
				(e.key === "Enter" || e.key === " ") && (e.preventDefault(), O(V(t)));
			}), W(e, r);
		}), j(i), j(r);
		var l = z(r, 2), u = (e) => {
			var t = Mu(), n = I(t), r = (e) => {
				var t = Au(), n = L(t), r = R(n, !0), i = z(n, 2), a = I(i), o = R(a, !0), s = R(z(a, 2));
				j(i);
				var c = z(i, 2), l = R(c, !0), u = z(c, 2);
				q(u, 21, () => V(ie).slice(0, 5), (e) => e.id, (e, t) => {
					var n = Ou(), r = I(n), i = R(r, !0), a = R(z(r));
					j(n), B((e) => {
						G(i, V(t).id), G(a, `${V(t).value ?? ""} (${e ?? ""})`);
					}, [() => re(V(t).value, V(y).node.value)]), W(e, n);
				}), j(u);
				var d = z(u, 2), f = (e) => {
					var t = ku(), n = R(t);
					B(() => G(n, `and ${V(ie).length - 5} more`)), W(e, t);
				};
				K(d, (e) => {
					V(ie).length > 5 && e(f);
				}), we(2), B((e, t) => {
					G(r, V(y).node.id), G(o, e), G(s, `${t ?? ""} of all`), G(l, V(y).node.column === 0 ? "Outcome" : "From patterns");
				}, [() => ne(V(y).node.value), () => re(V(y).node.value, V(h))]), W(e, t);
			}, i = (e) => {
				var t = ju(), n = L(t), r = R(n, !0), i = z(n, 2), a = R(i), o = z(i, 2), s = I(o), c = R(s, !0), l = R(z(s, 2));
				j(o), B((e, t) => {
					G(r, V(y).link.source), G(a, `to ${V(y).link.target ?? ""}`), G(c, e), G(l, `${t ?? ""} of all`);
				}, [() => ne(V(y).link.value), () => re(V(y).link.value, V(h))]), W(e, t);
			};
			K(n, (e) => {
				V(y).kind === "node" ? e(r) : e(i, -1);
			}), j(t), B(() => vi(t, V(E))), W(e, t);
		};
		K(l, (e) => {
			V(y) && e(u);
		}), j(n), Hi(n, (e) => F(b, e), () => V(b));
		var f = R(z(n, 2));
		B(() => {
			Y(r, "viewBox", `0 0 ${V(o)} ${V(d)}`), G(f, "Hover for details. Click a pattern or an outcome to filter the list below. Other patterns groups everything past the top patterns.");
		}), Cr("pointerleave", r, T), Bi(n, "clientWidth", (e) => F(a, e)), W(e, t);
	};
	K(oe, (e) => {
		t.flows.length === 0 ? e(se) : e(ce, -1);
	}), j(ae), B(() => Y(ae, "aria-label", `Reflections by pattern and proposal outcome, ${V(h)} total`)), W(e, ae), Ge();
}
wr([
	"pointermove",
	"click",
	"keydown"
]);
//#endregion
//#region src/panes/Reflections.svelte
var Lu = /* @__PURE__ */ U("<option> </option>"), Ru = /* @__PURE__ */ U("<div class=\"chips reflections-chips svelte-1qc7od9\"><span class=\"chip accent\"> </span> <button type=\"button\" class=\"chip\">Clear filter</button></div>"), zu = /* @__PURE__ */ U("<li><!></li>"), Bu = /* @__PURE__ */ U("<ul class=\"list\"></ul>"), Vu = /* @__PURE__ */ U("<div class=\"empty\"><strong>No reflections yet</strong> They appear once the worker finishes reflecting on a session.</div>"), Hu = /* @__PURE__ */ U("<div class=\"empty\"><strong>No reflections match this filter</strong> Clear the search or the pattern filter to see all reflections.</div>"), Uu = /* @__PURE__ */ U("<p class=\"reflections-lesson svelte-1qc7od9\"> </p>"), Wu = /* @__PURE__ */ U("<span> </span>"), Gu = /* @__PURE__ */ U("<li><button><div class=\"row__title\"><span class=\"grow\"> </span></div> <!> <div class=\"reflections-row__meta svelte-1qc7od9\"><span class=\"reflections-row__date muted svelte-1qc7od9\"> </span> <!></div></button></li>"), Ku = /* @__PURE__ */ U("<h4 class=\"day-heading svelte-1qc7od9\"> <span class=\"muted\"> </span></h4> <ul class=\"list\"></ul>", 1), qu = /* @__PURE__ */ U("<div class=\"scroll-list\"></div>"), Ju = /* @__PURE__ */ U("<div class=\"panel__head\"><h3> </h3></div>"), Yu = /* @__PURE__ */ U("<!> <div><!></div>", 1), Xu = /* @__PURE__ */ U("<span class=\"mono\"> </span>"), Zu = /* @__PURE__ */ U("<a class=\"chip accent svelte-1qc7od9\" href=\"#/review\"> </a>"), Qu = /* @__PURE__ */ U("<div class=\"chips\"></div>"), $u = /* @__PURE__ */ U("<p class=\"muted\">Nothing flagged as unverified.</p>"), ed = /* @__PURE__ */ U("<li class=\"svelte-1qc7od9\"> </li>"), td = /* @__PURE__ */ U("<ul class=\"reflection-checklist svelte-1qc7od9\"></ul>"), nd = /* @__PURE__ */ U("<p class=\"muted\">Empty.</p>"), rd = /* @__PURE__ */ U("<section><h4 class=\"reflection-section__heading svelte-1qc7od9\"> </h4> <!></section>"), id = /* @__PURE__ */ U("<div class=\"reflection-sections svelte-1qc7od9\"></div>"), ad = /* @__PURE__ */ U("<div class=\"meta\"><span class=\"mono\"> </span> <span> </span> <!> <!></div> <!> <!>", 1), od = /* @__PURE__ */ U("<p class=\"muted\">Loading reflection&hellip;</p>"), sd = /* @__PURE__ */ U("<div class=\"empty\"><strong>No reflection selected</strong> Pick a reflection from the list to read what the loop learned.</div>"), cd = /* @__PURE__ */ U("<div class=\"panel reflections-sankey-panel svelte-1qc7od9\"><div class=\"panel__body svelte-1qc7od9\"><!></div></div> <div class=\"toolbar\"><input type=\"search\" placeholder=\"Search pattern or lesson\" aria-label=\"Search reflections\" class=\"reflections-search svelte-1qc7od9\"/> <select aria-label=\"Filter by pattern\" class=\"reflections-pattern-select svelte-1qc7od9\"><option> </option><!></select> <button>Refresh</button></div> <!> <div class=\"reflections-split svelte-1qc7od9\"><div class=\"panel svelte-1qc7od9\"><div class=\"panel__head\"><h3>Reflections</h3> <span class=\"badge\"> </span></div> <div class=\"panel__body\"><!></div></div> <div class=\"panel svelte-1qc7od9\"><!> <div class=\"panel__body\"><!></div></div></div>", 1), ld = {
	hash: "svelte-1qc7od9",
	code: "\n  /* reflections */.reflections-sankey-panel.svelte-1qc7od9 .panel__body:where(.svelte-1qc7od9) {padding:1rem 1rem 0.5rem;}.reflections-search.svelte-1qc7od9 {min-width:14rem;}.reflections-pattern-select.svelte-1qc7od9 {min-width:12rem;}.reflections-chips.svelte-1qc7od9 {margin:0 0 0.9rem;}.reflections-split.svelte-1qc7od9 {display:grid;grid-template-columns:minmax(16rem, 24rem) minmax(0, 1fr);gap:1rem;align-items:start;}.reflections-split.svelte-1qc7od9 > :where(.svelte-1qc7od9) {min-width:0;}.day-heading.svelte-1qc7od9 {margin:0.9rem 0 0.3rem;padding:0 0.75rem;font-size:var(--fs-xs);font-weight:600;color:var(--muted);text-transform:uppercase;letter-spacing:0.03em;}.day-heading.svelte-1qc7od9:first-child {margin-top:0;}.reflections-row.svelte-1qc7od9 {padding-top:0.4rem;padding-bottom:0.4rem;}.reflections-row__meta.svelte-1qc7od9 {display:flex;flex-wrap:wrap;align-items:center;gap:0.3rem 0.4rem;margin-top:0.35rem;}.reflections-row__date.svelte-1qc7od9 {margin-right:0.2rem;font-size:var(--fs-xs);font-weight:400;font-variant-numeric:tabular-nums;}.reflections-row__meta.svelte-1qc7od9 .chip:where(.svelte-1qc7od9) {height:1.2rem;padding:0 0.45rem;}\n\n  /* Two lines of the lesson, not one cut mid-word. */.reflections-lesson.svelte-1qc7od9 {display:-webkit-box;margin:0.15rem 0 0;color:var(--muted);font-size:var(--fs-sm);line-height:1.35;overflow:hidden;-webkit-box-orient:vertical;-webkit-line-clamp:2;line-clamp:2;}a.chip.svelte-1qc7od9 {text-decoration:none;}.reflection-sections.svelte-1qc7od9 {display:flex;flex-direction:column;gap:0.75rem;margin-top:0.75rem;}.reflection-section.svelte-1qc7od9 {padding:0.6rem 0.75rem;border:1px solid var(--border);border-radius:var(--r-md);background:var(--panel);}.reflection-section__heading.svelte-1qc7od9 {margin:0 0 0.35rem;font-size:var(--fs-xs);font-weight:600;color:var(--fg-soft);text-transform:uppercase;letter-spacing:0.03em;}.reflection-section.svelte-1qc7od9 .body-doc {font-size:var(--fs-sm);}.reflection-section--lesson.svelte-1qc7od9 {background:var(--accent-soft);border-color:transparent;border-left:3px solid var(--accent);}.reflection-section--lesson.svelte-1qc7od9 .reflection-section__heading:where(.svelte-1qc7od9) {color:var(--accent);}.reflection-section--unverified.svelte-1qc7od9 {background:transparent;border-style:dashed;}.reflection-checklist.svelte-1qc7od9 {margin:0;padding-left:1.1rem;color:var(--muted);font-size:var(--fs-sm);}.reflection-checklist.svelte-1qc7od9 li:where(.svelte-1qc7od9) {margin:0.15rem 0;}\n\n  @media (max-width: 45rem) {.reflections-split.svelte-1qc7od9 {grid-template-columns:minmax(0, 1fr);}\n  }"
};
function ud(e, t) {
	We(t, !0), si(e, ld);
	let n = /* @__PURE__ */ P(Xt([])), r = /* @__PURE__ */ P(!0), i = /* @__PURE__ */ P(Xt([])), a = /* @__PURE__ */ P(Xt([])), o = /* @__PURE__ */ P(""), s = /* @__PURE__ */ P(null), c = /* @__PURE__ */ P(!1), l = /* @__PURE__ */ P(null), u = /* @__PURE__ */ P(null), d = /* @__PURE__ */ P(null), f = /* @__PURE__ */ P(!1), p = /* @__PURE__ */ P(Xt(/* @__PURE__ */ new Set())), m = /* @__PURE__ */ P(Xt([])), h = /* @__PURE__ */ M(() => Ql(V(n))), g = /* @__PURE__ */ M(() => $l(V(n), 10)), _ = /* @__PURE__ */ M(() => ru(V(n), V(i), V(a), 10, V(m))), v = /* @__PURE__ */ M(() => V(s) ? `Pattern: ${V(s)}` : V(c) ? eu : V(l) ? `Outcome: ${V(l)}` : null), y = /* @__PURE__ */ M(() => {
		let e = V(o).trim().toLowerCase();
		return V(n).filter((t) => V(s) && t.pattern !== V(s) || V(c) && V(g).has(t.pattern) || V(l) && nu(t.pattern, V(i), V(a)) !== V(l) ? !1 : !e || t.pattern.toLowerCase().includes(e) || (t.lesson ?? "").toLowerCase().includes(e));
	}), b = /* @__PURE__ */ M(() => Xl(V(y))), x = /* @__PURE__ */ M(() => V(d) ? iu(V(d).body) : []);
	function S(e) {
		return (e ?? "").split("\n")[0].trim();
	}
	function C(e) {
		let t = [];
		return e.artifacts_used?.length && t.push({
			label: `Used ${e.artifacts_used.length}`,
			cls: ""
		}), e.artifacts_helpful?.length && t.push({
			label: `Helpful ${e.artifacts_helpful.length}`,
			cls: "ok"
		}), e.artifacts_misfired?.length && t.push({
			label: `Misfired ${e.artifacts_misfired.length}`,
			cls: "err"
		}), t;
	}
	function w(e) {
		F(s, e || null, !0), F(c, !1), F(l, null);
	}
	function T(e) {
		if (e === "Other patterns") {
			let e = !V(c);
			F(c, e), F(s, null), F(l, null);
			return;
		}
		F(s, V(s) === e ? null : e, !0), F(c, !1), F(l, null);
	}
	function E(e) {
		F(l, V(l) === e ? null : e, !0), F(s, null), F(c, !1);
	}
	function ee() {
		F(s, null), F(c, !1), F(l, null);
	}
	function te(e) {
		return e.split("\n").map((e) => e.replace(/^[-*]\s*/, "").trim()).filter(Boolean);
	}
	async function D() {
		F(r, !0);
		try {
			F(n, await Z("reflections.list", {
				world: Q.world,
				limit: 500
			}), !0);
		} catch (e) {
			$(`could not load reflections: ${e.message}`);
		} finally {
			F(r, !1);
		}
	}
	async function O() {
		try {
			let e = await Z("review.queue", { world: Q.world });
			F(m, e, !0), F(p, new Set(e.map((e) => e.pattern)), !0);
		} catch {
			F(p, /* @__PURE__ */ new Set(), !0), F(m, [], !0);
		}
	}
	async function ne() {
		try {
			let [e, t] = await Promise.all([Z("router.inventory", { world: Q.world }), Z("curriculum.plan", { world: Q.world })]);
			F(i, e, !0), F(a, t.actions, !0);
		} catch (e) {
			$(`could not load proposal outcomes: ${e.message}`), F(i, [], !0), F(a, [], !0);
		}
	}
	async function re(e) {
		F(u, e, !0), F(d, null), F(f, !0);
		try {
			F(d, await Z("reflections.get", {
				world: Q.world,
				id: e
			}), !0);
		} catch (e) {
			$(`could not load reflection: ${e.message}`);
		} finally {
			F(f, !1);
		}
	}
	function ie() {
		let e = window.location.hash.replace(/^#\/?/, "").split("/");
		return e[0] === "reflections" && e[1] ? decodeURIComponent(e[1]) : null;
	}
	function ae() {
		let e = ie();
		e && e !== V(u) && re(e);
	}
	Ui(() => (D().then(() => {
		let e = ie();
		e && re(e);
	}), O(), ne(), window.addEventListener("hashchange", ae), () => window.removeEventListener("hashchange", ae)));
	var oe = cd(), se = L(oe), ce = I(se), le = I(ce), ue = (e) => {
		jc(e, { height: "280px" });
	}, de = (e) => {
		Iu(e, {
			get flows() {
				return V(_);
			},
			get selectedPattern() {
				return V(s);
			},
			get selectedOutcome() {
				return V(l);
			},
			height: 280,
			onSelectPattern: T,
			onSelectOutcome: E
		});
	};
	K(le, (e) => {
		V(r) ? e(ue) : e(de, -1);
	}), j(ce), j(se);
	var fe = z(se, 2), pe = I(fe);
	Ai(pe);
	var me = z(pe, 2), he = I(me), ge = R(he);
	he.value = he.__value = "", q(z(he), 17, () => V(h), (e) => e.pattern, (e, t) => {
		var n = Lu(), r = R(n), i = {};
		B(() => {
			G(r, `${V(t).pattern ?? ""} (${V(t).count ?? ""})`), i !== (i = V(t).pattern) && (n.value = (n.__value = i) ?? "");
		}), W(e, n);
	}), j(me);
	var _e;
	Si(me);
	var ve = z(me, 2);
	j(fe);
	var ye = z(fe, 2), be = (e) => {
		var t = Ru(), n = I(t), r = R(n, !0), i = z(n, 2);
		j(t), B(() => G(r, V(v))), H("click", i, ee), W(e, t);
	};
	K(ye, (e) => {
		V(v) && e(be);
	});
	var k = z(ye, 2), xe = I(k), A = I(xe), Se = R(z(I(A), 2), !0);
	j(A);
	var Ce = z(A, 2), we = I(Ce), Te = (e) => {
		var t = Bu();
		q(t, 20, () => Array.from({ length: 6 }), Yr, (e, t) => {
			var n = zu();
			jc(I(n), { height: "2.6rem" }), j(n), W(e, n);
		}), j(t), W(e, t);
	}, Ee = (e) => {
		W(e, Vu());
	}, De = (e) => {
		W(e, Hu());
	}, Oe = (e) => {
		var t = qu();
		q(t, 21, () => V(b), (e) => e.day, (e, t) => {
			var n = Ku(), r = L(n), i = I(r), a = R(z(i));
			j(r);
			var o = z(r, 2);
			q(o, 21, () => V(t).items, (e) => e.id, (e, t) => {
				var n = Gu(), r = I(n);
				let i;
				var a = I(r), o = I(a), s = R(o, !0);
				j(a);
				var c = z(a, 2), l = (e) => {
					var n = Uu(), r = R(n, !0);
					B((e) => G(r, e), [() => S(V(t).lesson)]), W(e, n);
				}, d = /* @__PURE__ */ M(() => S(V(t).lesson));
				K(c, (e) => {
					V(d) && e(l);
				});
				var f = z(c, 2), p = I(f), m = R(p, !0);
				q(z(p, 2), 17, () => C(V(t)), Yr, (e, t) => {
					var n = Wu(), r = R(n, !0);
					B(() => {
						J(n, 1, `chip ${V(t).cls ?? ""}`, "svelte-1qc7od9"), G(r, V(t).label);
					}), W(e, n);
				}), j(f), j(r), j(n), B((e) => {
					i = J(r, 1, "row reflections-row svelte-1qc7od9", null, i, { selected: V(t).id === V(u) }), Y(o, "title", V(t).pattern), G(s, V(t).pattern), G(m, e);
				}, [() => Qs(Zl(V(t)))]), H("click", r, () => re(V(t).id)), W(e, n);
			}), j(o), B((e) => {
				G(i, `${V(t).label ?? ""} `), G(a, `(${e ?? ""})`);
			}, [() => ec(V(t).items.length, "reflection")]), W(e, n);
		}), j(t), W(e, t);
	};
	K(we, (e) => {
		V(r) ? e(Te) : V(n).length === 0 ? e(Ee, 1) : V(y).length === 0 ? e(De, 2) : e(Oe, -1);
	}), j(Ce), j(xe);
	var ke = z(xe, 2), Ae = I(ke), je = (e) => {
		var t = Ju(), n = R(I(t), !0);
		j(t), B(() => G(n, V(d).pattern)), W(e, t);
	};
	K(Ae, (e) => {
		V(d) && e(je);
	});
	var Me = z(Ae, 2), Ne = I(Me), Pe = (e) => {
		var t = Yu(), n = L(t);
		jc(n, {
			height: "1.2rem",
			width: "12rem"
		});
		var r = z(n, 2);
		vi(r, "", {}, { "margin-top": "0.6rem" }), jc(I(r), { height: "10rem" }), j(r), W(e, t);
	}, Fe = (e) => {
		var t = ad(), n = L(t), r = I(n), i = R(r, !0), a = z(r, 2), o = R(a, !0), s = z(a, 2), c = (e) => {
			var t = Xu(), n = R(t, !0);
			B(() => G(n, V(d).session_id)), W(e, t);
		};
		K(s, (e) => {
			V(d).session_id && e(c);
		});
		var l = z(s, 2), u = (e) => {
			var t = Zu(), n = R(t);
			B(() => G(n, `${V(d).pattern ?? ""}, in review`)), W(e, t);
		}, f = /* @__PURE__ */ M(() => V(p).has(V(d).pattern));
		K(l, (e) => {
			V(f) && e(u);
		}), j(n);
		var m = z(n, 2), h = (e) => {
			var t = Qu();
			q(t, 21, () => C(V(d)), Yr, (e, t) => {
				var n = Wu(), r = R(n, !0);
				B(() => {
					J(n, 1, `chip ${V(t).cls ?? ""}`, "svelte-1qc7od9"), G(r, V(t).label);
				}), W(e, n);
			}), j(t), W(e, t);
		}, g = /* @__PURE__ */ M(() => C(V(d)).length > 0);
		K(m, (e) => {
			V(g) && e(h);
		});
		var _ = z(m, 2), v = (e) => {
			var t = id();
			q(t, 21, () => V(x), (e) => e.heading, (e, t) => {
				var n = rd();
				let r;
				var i = I(n), a = R(i, !0), o = z(i, 2), s = (e) => {
					var n = Fr(), r = L(n), i = (e) => {
						W(e, $u());
					}, a = /* @__PURE__ */ M(() => te(V(t).text).length === 0), o = (e) => {
						var n = td();
						q(n, 21, () => te(V(t).text), Yr, (e, t) => {
							var n = ed(), r = R(n, !0);
							B(() => G(r, V(t))), W(e, n);
						}), j(n), W(e, n);
					};
					K(r, (e) => {
						V(a) ? e(i) : e(o, -1);
					}), W(e, n);
				}, c = (e) => {
					vu(e, { get text() {
						return V(t).text;
					} });
				}, l = (e) => {
					W(e, nd());
				};
				K(o, (e) => {
					V(t).heading === "Not verified" ? e(s) : V(t).text ? e(c, 1) : e(l, -1);
				}), j(n), B(() => {
					r = J(n, 1, "reflection-section svelte-1qc7od9", null, r, {
						"reflection-section--lesson": V(t).heading === "Reusable lesson",
						"reflection-section--unverified": V(t).heading === "Not verified"
					}), G(a, V(t).heading);
				}), W(e, n);
			}), j(t), W(e, t);
		}, y = (e) => {
			vu(e, { get text() {
				return V(d).body;
			} });
		};
		K(_, (e) => {
			V(x).length > 0 ? e(v) : e(y, -1);
		}), B((e) => {
			G(i, V(d).id), G(o, e);
		}, [() => Qs(Zl(V(d)))]), W(e, t);
	}, Ie = (e) => {
		W(e, od());
	}, Le = (e) => {
		W(e, sd());
	};
	K(Ne, (e) => {
		V(f) ? e(Pe) : V(d) ? e(Fe, 1) : V(u) ? e(Ie, 2) : e(Le, -1);
	}), j(Me), j(ke), j(k), B(() => {
		G(ge, `All patterns (${V(n).length ?? ""})`), _e !== (_e = V(s) ?? "") && (me.value = (me.__value = _e) ?? "", xi(me, _e)), G(Se, V(y).length);
	}), Fi(pe, () => V(o), (e) => F(o, e)), H("change", me, (e) => w(e.target.value)), H("click", ve, D), W(e, oe), Ge();
}
wr(["change", "click"]);
//#endregion
//#region ../../node_modules/.bun/svelte@5.57.0/node_modules/svelte/src/reactivity/map.js
var dd = class extends Map {
	#e = /* @__PURE__ */ new Map();
	#t = /* @__PURE__ */ P(0);
	#n = /* @__PURE__ */ P(0);
	#r = tr || -1;
	constructor(e) {
		if (super(), e) {
			for (var [t, n] of e) super.set(t, n);
			this.#n.v = super.size;
		}
	}
	#i(e) {
		return tr === this.#r ? /* @__PURE__ */ P(e) : Wt(e);
	}
	has(e) {
		var t = this.#e, n = t.get(e);
		if (n === void 0) {
			if (super.has(e)) n = this.#i(0), t.set(e, n);
			else return V(this.#t), !1;
		}
		return V(n), !0;
	}
	forEach(e, t) {
		this.#a(), super.forEach(e, t);
	}
	get(e) {
		var t = this.#e, n = t.get(e);
		if (n === void 0) {
			if (super.has(e)) n = this.#i(0), t.set(e, n);
			else {
				V(this.#t);
				return;
			}
		}
		return V(n), super.get(e);
	}
	getOrInsert(e, t) {
		return super.has(e) || this.set(e, t), this.get(e);
	}
	getOrInsertComputed(e, t) {
		return super.has(e) || this.set(e, t(e)), this.get(e);
	}
	set(e, t) {
		var n = this.#e, r = n.get(e), i = super.get(e), a = super.set(e, t), o = this.#t;
		if (r === void 0) r = this.#i(0), n.set(e, r), F(this.#n, super.size), Jt(o);
		else if (i !== t) {
			Jt(r);
			var s = o.reactions === null ? null : new Set(o.reactions);
			(s === null || !r.reactions?.every((e) => s.has(e))) && Jt(o);
		}
		return a;
	}
	delete(e) {
		var t = this.#e, n = t.get(e), r = super.delete(e);
		return n !== void 0 && (t.delete(e), F(n, -1)), r && (F(this.#n, super.size), Jt(this.#t)), r;
	}
	clear() {
		if (super.size !== 0) {
			super.clear();
			var e = this.#e;
			F(this.#n, 0);
			for (var t of e.values()) F(t, -1);
			Jt(this.#t), e.clear();
		}
	}
	#a() {
		V(this.#t);
		var e = this.#e;
		if (this.#n.v !== e.size) {
			for (var t of super.keys()) if (!e.has(t)) {
				var n = this.#i(0);
				e.set(t, n);
			}
		}
		for ([, n] of this.#e) V(n);
	}
	keys() {
		return V(this.#t), super.keys();
	}
	values() {
		return this.#a(), super.values();
	}
	entries() {
		return this.#a(), super.entries();
	}
	[Symbol.iterator]() {
		return this.entries();
	}
	get size() {
		return V(this.#n), super.size;
	}
}, fd = /^(\d{4}-\d{2}-\d{2})-/;
function pd(e) {
	let t = /* @__PURE__ */ new Map();
	for (let n of e) {
		let e = fd.exec(n), r = e ? e[1] : "unknown";
		t.set(r, (t.get(r) ?? 0) + 1);
	}
	let n = [...t.entries()].map(([e, t]) => ({
		day: e,
		count: t
	})).sort((e, t) => e.day.localeCompare(t.day));
	return {
		count: e.length,
		days: n,
		preview: e.slice(0, 3)
	};
}
function md(e) {
	let t = (e ?? "").split("\n")[0].trim();
	return t.length > 60 ? `${t.slice(0, 57)}...` : t;
}
function hd(e, t) {
	let n = new Set(t);
	return e.filter((e) => e.action === "escalate").map((e) => ({
		pattern: e.pattern,
		reason: e.reason,
		evidenceCount: e.sources.length,
		hasProposal: n.has(e.pattern)
	})).sort((e, t) => e.pattern < t.pattern ? -1 : +(e.pattern > t.pattern));
}
function gd(e, t) {
	return e.get(t) ?? "";
}
function _d(e, t) {
	return e === null || t === null ? null : e === t.pattern ? e : null;
}
function vd(e) {
	let t = e?.status === "retired" ? "retired" : "accepted";
	return e?.remote_error ? {
		verb: `${t} locally; ${e.remote_error}`,
		kind: "error"
	} : {
		verb: t,
		kind: "ok"
	};
}
//#endregion
//#region src/components/DiffView.svelte
var yd = /* @__PURE__ */ U("<span> </span>"), bd = /* @__PURE__ */ U("<div class=\"diff-view\"><div class=\"diff-view__bar svelte-dnz73y\"><label class=\"control svelte-dnz73y\"><input type=\"checkbox\"/> <span>Wrap lines</span></label></div> <pre></pre></div>"), xd = {
	hash: "svelte-dnz73y",
	code: ".diff-view__bar.svelte-dnz73y {display:flex;justify-content:flex-end;margin-bottom:0.35rem;}.diff-view__bar.svelte-dnz73y .control:where(.svelte-dnz73y) {display:inline-flex;align-items:center;gap:0.35rem;font-size:var(--fs-xs);color:var(--muted);}.diff.nowrap.svelte-dnz73y {white-space:pre;overflow-x:auto;}\n\n  /* Same colours as the shared pre.diff rule, plus a dimmed hunk header: a\n     line of @@ markers reads as structure, not content, and full accent\n     colour competed with the add/remove lines for attention. */.add.svelte-dnz73y {color:var(--ok);}.del.svelte-dnz73y {color:var(--err);}.hunk.svelte-dnz73y {color:var(--muted);opacity:0.85;}"
};
function Sd(e, t) {
	We(t, !0), si(e, xd);
	let n = X(t, "text", 3, ""), r = /* @__PURE__ */ M(() => su(n())), i = /* @__PURE__ */ P(!0);
	var a = bd(), o = I(a), s = I(o), c = I(s);
	Ai(c), we(2), j(s), j(o);
	var l = z(o, 2);
	let u;
	q(l, 21, () => V(r), Yr, (e, t) => {
		var n = yd(), r = R(n, !0);
		B(() => {
			J(n, 1, di(V(t).cls), "svelte-dnz73y"), G(r, V(t).text + "\n");
		}), W(e, n);
	}), j(l), j(a), B(() => u = J(l, 1, "diff svelte-dnz73y", null, u, { nowrap: !V(i) })), Ii(c, () => V(i), (e) => F(i, e)), W(e, a), Ge();
}
//#endregion
//#region src/panes/Review.svelte
var Cd = /* @__PURE__ */ U("<div class=\"empty\"><strong>Nothing is staged</strong> Run curriculum from the Loop pane to look for patterns that reached the threshold.</div>"), wd = /* @__PURE__ */ U("<span class=\"chip warn\">retirement</span>"), Td = /* @__PURE__ */ U("<li><button role=\"option\"><div class=\"row__title\"><span aria-hidden=\"true\"></span> <span class=\"grow\"> </span></div> <div class=\"meta\"><span class=\"chip\"> </span> <!> <span class=\"chip\"> </span> <span> </span></div></button></li>"), Ed = /* @__PURE__ */ U("<ul class=\"list scroll-list\" role=\"listbox\" aria-label=\"Staged proposals\"></ul>"), Dd = /* @__PURE__ */ U("<div class=\"panel\"><div class=\"panel__body\"><div class=\"skeleton-stack svelte-57b3fn\"><!> <!> <!> <!></div></div></div>"), Od = /* @__PURE__ */ U("<div class=\"panel\"><div class=\"panel__body\"><div class=\"notice error\"> </div></div></div>"), kd = /* @__PURE__ */ U("<span class=\"badge mono\"> </span>"), Ad = /* @__PURE__ */ U("<div class=\"notice\"> </div>"), jd = /* @__PURE__ */ U("<div class=\"notice error\"> </div>"), Md = /* @__PURE__ */ U("<div class=\"notice error\">This proposal changed after it was opened. Press Refresh, then open it again before acting.</div>"), Nd = /* @__PURE__ */ U("<div class=\"sources__day svelte-57b3fn\"><span class=\"chip\"> </span> <span class=\"muted\"> </span></div>"), Pd = /* @__PURE__ */ U("<div class=\"sources__panel svelte-57b3fn\"></div>"), Fd = /* @__PURE__ */ U("<div class=\"sources svelte-57b3fn\"><button class=\"ghost sources__toggle svelte-57b3fn\"> </button> <!></div>"), Id = /* @__PURE__ */ U("<div class=\"notice revise-note svelte-57b3fn\"><span class=\"grow\"> </span> <button class=\"ghost\" aria-label=\"Dismiss requested-changes note\">Dismiss</button></div>"), Ld = /* @__PURE__ */ U("<pre class=\"file svelte-57b3fn\"> </pre>"), Rd = /* @__PURE__ */ U("<span class=\"muted\"> </span>"), zd = /* @__PURE__ */ U("<button>Cancel</button> <button class=\"primary\">Submit</button>", 1), Bd = /* @__PURE__ */ U("<div class=\"revise-panel svelte-57b3fn\"><label for=\"revise-instruction\" class=\"svelte-57b3fn\">Request changes</label> <textarea id=\"revise-instruction\" placeholder=\"Describe what should change. The drafter will rewrite the proposal and keep the rest.\" class=\"svelte-57b3fn\"></textarea> <div class=\"revise-panel__foot svelte-57b3fn\"><span class=\"muted\"> </span> <span class=\"spacer\"></span> <!></div></div>"), Vd = /* @__PURE__ */ U("<button class=\"primary svelte-57b3fn\"> </button>"), Hd = /* @__PURE__ */ U("<button class=\"danger svelte-57b3fn\">Reject proposal</button>"), Ud = /* @__PURE__ */ U("<option> </option>"), Wd = /* @__PURE__ */ U("<div class=\"panel\"><div class=\"panel__head\"><h3> </h3> <span class=\"chip\"> </span> <!> <span class=\"spacer\"></span> <span> </span></div> <div class=\"panel__body detail-scroll svelte-57b3fn\"><!> <!> <!> <!> <!> <div class=\"tabs svelte-57b3fn\" role=\"tablist\"><button type=\"button\" role=\"tab\">Proposal</button> <button type=\"button\" role=\"tab\">Diff</button></div> <!></div></div> <div class=\"detail-footer svelte-57b3fn\"><!> <div class=\"action-bar svelte-57b3fn\"><!> <button class=\"svelte-57b3fn\">Request changes</button> <!> <button class=\"danger svelte-57b3fn\">Discard</button> <span class=\"toolbar__spacer svelte-57b3fn\"></span> <label class=\"control svelte-57b3fn\"><span>Move to</span> <select class=\"svelte-57b3fn\"></select></label> <button class=\"svelte-57b3fn\">Apply</button></div></div>", 1), Gd = /* @__PURE__ */ U("<div class=\"panel\"><div class=\"panel__body\"><div class=\"empty\"><strong>No proposal selected</strong> Pick a staged proposal from the list to review its diff and decide.</div></div></div>"), Kd = /* @__PURE__ */ U("<div class=\"empty\"><strong>Nothing escalated.</strong> An artifact lands here when it keeps recurring at nearly its pre-redraft rate after using up its redraft budget.</div>"), qd = /* @__PURE__ */ U("<span class=\"chip accent\">proposal staged</span>"), Jd = /* @__PURE__ */ U("<li class=\"escalated__row svelte-57b3fn\"><div class=\"row__title\"><span class=\"grow mono\"> </span> <span class=\"chip\"> </span> <!></div> <p class=\"meta\"> </p> <div class=\"escalated__action svelte-57b3fn\"><input type=\"text\" placeholder=\"Optional instruction for the redraft\" class=\"svelte-57b3fn\"/> <button><!></button></div></li>"), Yd = /* @__PURE__ */ U("<p class=\"meta escalated__hint svelte-57b3fn\">Create proposal always keeps the current artifact type and sends this row's reason to the drafter. For a type change, use Move to on the\n        proposal once it opens here, or Rehome from Artifacts.</p> <ul class=\"list\"></ul>", 1), Xd = /* @__PURE__ */ U("<div class=\"toolbar\"><button>Refresh</button></div> <div class=\"split\"><div class=\"panel\"><div class=\"panel__head\"><h3>Staged proposals</h3> <span class=\"badge accent\"> </span></div> <div class=\"panel__body\"><!></div></div> <div class=\"detail svelte-57b3fn\"><!></div></div> <div class=\"panel escalated svelte-57b3fn\"><div class=\"panel__head\"><h3>Escalated</h3> <span class=\"badge warn\"> </span> <span class=\"spacer\"></span> <span class=\"meta\">Recurring almost as often as before a redraft. Try one more redraft, or change the type or split the pattern yourself.</span></div> <div class=\"panel__body\"><!></div></div>", 1), Zd = {
	hash: "svelte-57b3fn",
	code: "\n  /* review */.file.svelte-57b3fn {max-height:26rem;margin:0;overflow:auto;padding:0.75rem 0.85rem;border:1px solid var(--border);border-radius:var(--r-md);background:var(--panel);font-family:var(--font-mono);font-size:var(--fs-sm);line-height:1.55;white-space:pre-wrap;overflow-wrap:anywhere;}.detail.svelte-57b3fn {display:flex;flex-direction:column;gap:1.1rem;}.skeleton-stack.svelte-57b3fn {display:flex;flex-direction:column;gap:0.6rem;}.revise-note.svelte-57b3fn {align-items:center;background:var(--panel);}.detail-scroll.svelte-57b3fn {scroll-margin-bottom:1rem;}.sources.svelte-57b3fn {margin:0 0 0.9rem;}.sources__toggle.svelte-57b3fn {font-size:var(--fs-xs);padding:0.2rem 0.5rem;}.sources__panel.svelte-57b3fn {display:flex;flex-wrap:wrap;gap:0.4rem 0.6rem;margin-top:0.5rem;padding:0.6rem 0.7rem;border:1px solid var(--border);border-radius:var(--r-md);background:var(--panel);}.sources__day.svelte-57b3fn {display:flex;align-items:center;gap:0.35rem;font-size:var(--fs-xs);}.tabs.svelte-57b3fn {display:flex;gap:0.3rem;margin:0 0 0.75rem;border-bottom:1px solid var(--border);}.tabs.svelte-57b3fn button:where(.svelte-57b3fn) {background:none;border:none;border-radius:0;border-bottom:2px solid transparent;padding:0.4rem 0.2rem;margin-right:0.9rem;color:var(--muted);font-weight:500;}.tabs.svelte-57b3fn button.active:where(.svelte-57b3fn) {color:var(--fg);border-bottom-color:var(--accent);}\n\n  /* The footer (revise panel plus action bar) sticks as one unit; the panel\n     body above gets padding-bottom bound to this element's rendered height,\n     so the sticky footer never covers the last lines of the proposal. */.detail-footer.svelte-57b3fn {position:sticky;bottom:0;display:flex;flex-direction:column;background:var(--surface);border-top:1px solid var(--border);\n    /* Lets .action-bar query its own rendered width below, since the detail\n       column's width depends on the rail and list panel next to it, not the\n       viewport. */container-type:inline-size;}.action-bar.svelte-57b3fn {display:grid;grid-template-columns:auto auto auto 1fr auto auto;align-items:center;gap:0.6rem;padding:0.75rem 0.9rem;}\n\n  /* Below this width the six-item row no longer fits. Wrapping each item on\n     its own stranded Apply alone on its own line. Put Move to and Apply on\n     one grid row instead, so they always wrap or stay together as a pair. */\n  @container (max-width: 34rem) {.action-bar.svelte-57b3fn {grid-template-columns:1fr 1fr;row-gap:0.5rem;}.action-bar.svelte-57b3fn > :where(.svelte-57b3fn):nth-child(1) {grid-column:1 / -1;}.action-bar.svelte-57b3fn > :where(.svelte-57b3fn):nth-child(2) {grid-column:1;}.action-bar.svelte-57b3fn > :where(.svelte-57b3fn):nth-child(3) {grid-column:2;}.action-bar.svelte-57b3fn > :where(.svelte-57b3fn):nth-child(4) {display:none;}.action-bar.svelte-57b3fn > :where(.svelte-57b3fn):nth-child(5) {grid-column:1;}.action-bar.svelte-57b3fn > :where(.svelte-57b3fn):nth-child(6) {grid-column:2;}.action-bar.svelte-57b3fn .control:where(.svelte-57b3fn) {min-width:0;}.action-bar.svelte-57b3fn select:where(.svelte-57b3fn) {min-width:0;width:100%;}\n  }.revise-panel.svelte-57b3fn {display:flex;flex-direction:column;gap:0.4rem;padding:0.75rem 0.9rem;border-bottom:1px solid var(--border);}.revise-panel.svelte-57b3fn label:where(.svelte-57b3fn) {font-size:var(--fs-sm);font-weight:600;}.revise-panel.svelte-57b3fn textarea:where(.svelte-57b3fn) {min-height:5.5rem;resize:vertical;}.revise-panel__foot.svelte-57b3fn {display:flex;align-items:center;gap:0.5rem;font-size:var(--fs-xs);}.escalated.svelte-57b3fn {margin-top:1.1rem;}.escalated__hint.svelte-57b3fn {margin:0 0 0.75rem;}.escalated__row.svelte-57b3fn {display:flex;flex-direction:column;gap:0.4rem;}.escalated__action.svelte-57b3fn {display:flex;gap:0.5rem;}.escalated__action.svelte-57b3fn input:where(.svelte-57b3fn) {flex:1;min-width:0;}"
};
function Qd(e, t) {
	We(t, !0), si(e, Zd);
	let n = [
		"skill",
		"hook",
		"rule",
		"agent",
		"none"
	], r = 4e3, i = /* @__PURE__ */ P(Xt([])), a = /* @__PURE__ */ P(Xt([])), o = /* @__PURE__ */ M(() => hd(V(a), V(i).map((e) => e.pattern))), s = new dd(), c = /* @__PURE__ */ P(Xt(/* @__PURE__ */ new Set())), l = /* @__PURE__ */ P(null), u = /* @__PURE__ */ P(""), d = /* @__PURE__ */ P(null), f = /* @__PURE__ */ P(null), p = /* @__PURE__ */ P(!1), m = /* @__PURE__ */ P("skill"), h = /* @__PURE__ */ P(!1), g = /* @__PURE__ */ P(null), _ = /* @__PURE__ */ P(null), v = 0, y = /* @__PURE__ */ P("proposal"), b = /* @__PURE__ */ P(!1), x = /* @__PURE__ */ P(!1), S = /* @__PURE__ */ P(""), C = /* @__PURE__ */ P(!1), w = /* @__PURE__ */ P(null), T = /* @__PURE__ */ P(0), E = null, ee = /* @__PURE__ */ P(64);
	function te() {
		F(w, Date.now(), !0), F(T, 0), E = setInterval(() => {
			F(T, Math.floor((Date.now() - (V(w) ?? Date.now())) / 1e3), !0);
		}, 1e3);
	}
	function D() {
		E && clearInterval(E), E = null, F(w, null);
	}
	Wi(D);
	async function O() {
		F(f, null);
		try {
			F(i, await Z("review.queue", { world: Q.world }), !0);
		} catch (e) {
			$(`could not load review queue: ${e.message}`);
		}
	}
	async function ne() {
		try {
			let e = await Z("curriculum.plan", { world: Q.world });
			F(a, e.actions, !0);
		} catch (e) {
			$(`could not load escalations: ${e.message}`);
		}
	}
	async function re() {
		await Promise.all([O(), ne()]);
	}
	async function ie(e) {
		if (V(C)) return;
		F(d, e, !0), F(l, null), F(u, ""), F(f, null), F(g, null), F(h, !0), F(y, "proposal"), F(b, !1), F(x, !1), F(_, null);
		let t = ++v, n, r;
		try {
			[n, r] = await Promise.all([Z("review.detail", {
				world: Q.world,
				pattern: e
			}), Z("review.diff", {
				world: Q.world,
				pattern: e
			})]);
		} catch (n) {
			t === v && (F(g, {
				pattern: e,
				message: n.message
			}, !0), F(h, !1), $(`could not load proposal: ${n.message}`));
			return;
		}
		if (t !== v) return;
		let i = n.reviewed_state === r.reviewed_state;
		F(p, !i), F(f, i ? n.reviewed_state : null, !0), F(l, n, !0), F(u, r.diff, !0), F(m, n.artifact_type, !0), F(h, !1);
	}
	function ae(e) {
		e < 0 || e >= V(i).length || ie(V(i)[e].pattern);
	}
	function oe(e) {
		if (V(C) || V(i).length === 0 || e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
		e.preventDefault();
		let t = V(i).findIndex((e) => e.pattern === V(d));
		e.key === "ArrowDown" ? ae(t === -1 ? 0 : Math.min(t + 1, V(i).length - 1)) : ae(t === -1 ? 0 : Math.max(t - 1, 0));
	}
	async function se(e, t) {
		let n = V(f);
		F(f, null);
		try {
			let r = await e(n);
			if (r && typeof r == "object" && "verb" in r) {
				let e = r;
				$(`${V(d)} ${e.verb}`, e.kind);
			} else $(`${V(d)} ${typeof r == "string" ? r : t}`, "ok");
		} catch (e) {
			$(`could not act on ${V(d)}: ${e.message}`);
		}
		F(d, null), F(l, null), F(x, !1), F(_, null), await re(), Q.statusSeq += 1;
	}
	function ce() {
		let e = _d(V(d), V(l));
		e && se(async (t) => vd(await Z("skill.accept", {
			world: Q.world,
			pattern: e,
			reviewed_state: t
		})), "accepted");
	}
	function le() {
		let e = _d(V(d), V(l));
		e && se(() => Z("skill.reject", {
			world: Q.world,
			pattern: e
		}), "rejected");
	}
	function ue() {
		let e = _d(V(d), V(l));
		e && window.confirm(`Discard ${e}? The branch is deleted and the pattern is hidden until new evidence brings it back.`) && se(() => Z("router.delete", {
			world: Q.world,
			pattern: e,
			confirm: !0
		}), "discarded");
	}
	function de() {
		let e = _d(V(d), V(l));
		if (!e) return;
		let t = V(m) === "none" ? "retirement staged. Accept it to remove the artifact." : `re-home to ${V(m)} staged. Accept it to apply the move.`, n = V(m) === "none";
		se(() => Z("router.rehome", {
			world: Q.world,
			pattern: e,
			artifact_type: V(m),
			confirm: n
		}), t);
	}
	function fe() {
		F(x, !0);
	}
	function pe() {
		F(_, null);
	}
	function me() {
		F(x, !1), F(S, "");
	}
	async function he() {
		let e = V(d), t = V(S).trim();
		if (e && V(l) && V(f) !== null && t.length !== 0) {
			F(C, !0), te();
			try {
				let n = await Z("review.revise", {
					world: Q.world,
					pattern: e,
					reviewed_state: V(f),
					instruction: t
				});
				V(d) === e && (F(l, n.detail, !0), F(u, n.diff, !0), F(f, n.reviewed_state, !0), F(p, !1), F(y, "diff"), F(x, !1), F(S, ""), F(_, t, !0)), $(`Revised: ${md(t)}`, "ok");
			} catch (t) {
				$(`could not revise ${e}: ${t.message}`);
			} finally {
				F(C, !1), D();
			}
		}
	}
	function ge(e, t) {
		s.set(e, t);
	}
	async function _e(e) {
		if (V(c).has(e) || V(C)) return;
		F(c, new Set(V(c)).add(e), !0);
		let t = V(o).find((t) => t.pattern === e), n = gd(s, e).trim(), r = Q.world, i = v;
		try {
			let a = await Z("artifacts.refine", {
				world: r,
				pattern: e,
				...t?.reason ? { reason: t.reason } : {},
				...n.length > 0 ? { instruction: n } : {}
			});
			if (i !== v || Q.world !== r) {
				$(`${e}: proposal ${a.created ? "staged" : "already staged"} in ${r}.`, "ok");
				return;
			}
			if ($(a.created ? `${e}: proposal staged.` : `${e}: a proposal was already staged.`, "ok"), ge(e, ""), await re(), i !== v || Q.world !== r) return;
			await ie(e), Q.statusSeq += 1;
		} catch (t) {
			let n = i !== v || Q.world !== r, a = t.message;
			$(n ? `could not create a proposal for ${e} in ${r}: ${a}` : `could not create a proposal for ${e}: ${a}`);
		} finally {
			let t = new Set(V(c));
			t.delete(e), F(c, t, !0);
		}
	}
	let ve = /* @__PURE__ */ M(() => _d(V(d), V(l))), ye = /* @__PURE__ */ M(() => V(ve) !== null && V(f) !== null && !V(l)?.accept_blocked), be = /* @__PURE__ */ M(() => V(ye) && !V(C)), k = /* @__PURE__ */ M(() => V(l) ? V(l).accept_blocked ? {
		cls: "err",
		label: "Accept blocked"
	} : V(p) ? {
		cls: "warn",
		label: "Out of sync"
	} : V(ye) ? {
		cls: "ok",
		label: "Ready to accept"
	} : {
		cls: "warn",
		label: "Loading"
	} : {
		cls: "",
		label: ""
	}), xe = /* @__PURE__ */ M(() => V(be) ? "" : V(C) ? "Wait for the revision to finish." : V(l)?.accept_blocked ? `Accept is blocked: ${V(l).accept_blocked}` : V(p) ? "This proposal changed after it was opened. Press Refresh, then open it again." : "Loading the proposal, one moment."), A = /* @__PURE__ */ M(() => pd(V(l)?.sources ?? []));
	Ui(async () => {
		await re();
		let e = Q.openReviewPattern;
		e !== null && (Q.openReviewPattern = null, await ie(e));
	});
	var Se = Xd(), Ce = L(Se), Te = R(Ce), Ee = z(Ce, 2), De = I(Ee), Oe = I(De), ke = R(z(I(Oe), 2), !0);
	j(Oe);
	var Ae = z(Oe, 2), je = I(Ae), Me = (e) => {
		W(e, Cd());
	}, Ne = (e) => {
		var t = Ed();
		q(t, 21, () => V(i), (e) => e.pattern, (e, t) => {
			var n = Td(), r = I(n);
			let i;
			var a = I(r), o = I(a), s = R(z(o, 2), !0);
			j(a);
			var c = z(a, 2), l = I(c), u = R(l, !0), f = z(l, 2), p = (e) => {
				W(e, wd());
			};
			K(f, (e) => {
				V(t).status === "retired" && e(p);
			});
			var m = z(f, 2), h = R(m, !0), g = R(z(m, 2), !0);
			j(c), j(r), j(n), B((e, n) => {
				i = J(r, 1, "row", null, i, { selected: V(t).pattern === V(d) }), Y(r, "aria-selected", V(t).pattern === V(d)), r.disabled = V(C), J(o, 1, `dot ${V(t).status === "retired" ? "warn" : "ok"}`), G(s, V(t).pattern), G(u, V(t).artifact_type), G(h, e), G(g, n);
			}, [() => ec(V(t).count ?? 0, "source"), () => Qs(V(t).staged_at ?? null)]), H("click", r, () => ie(V(t).pattern)), W(e, n);
		}), j(t), H("keydown", t, oe), W(e, t);
	};
	K(je, (e) => {
		V(i).length === 0 ? e(Me) : e(Ne, -1);
	}), j(Ae), j(De);
	var Pe = z(De, 2), Fe = I(Pe), Ie = (e) => {
		var t = Dd(), n = I(t), r = I(n), i = I(r);
		jc(i, {
			width: "40%",
			height: "1.4rem"
		});
		var a = z(i, 2);
		jc(a, { height: "1rem" });
		var o = z(a, 2);
		jc(o, { height: "1rem" }), jc(z(o, 2), {
			width: "70%",
			height: "1rem"
		}), j(r), j(n), j(t), W(e, t);
	}, Le = (e) => {
		var t = Od(), n = I(t), r = R(I(n));
		j(n), j(t), B(() => G(r, `Could not load ${V(g).pattern ?? ""}: ${V(g).message ?? ""}`)), W(e, t);
	}, Re = (e) => {
		var t = Wd(), i = L(t), a = I(i), o = I(a), s = R(o, !0), c = z(o, 2), d = R(c, !0), h = z(c, 2), g = (e) => {
			var t = kd(), n = R(t, !0);
			B(() => G(n, V(l).artifact_path)), W(e, t);
		};
		K(h, (e) => {
			V(l).artifact_path && e(g);
		});
		var v = z(h, 4), w = R(v, !0);
		j(a);
		var E = z(a, 2);
		let te;
		var D = I(E), O = (e) => {
			var t = Ad(), n = R(t);
			B(() => G(n, `This branch retires ${V(l).pattern ?? ""}. Accepting it deletes the ${V(l).artifact_type ?? ""} and records the pattern as
              retired, so the body below is empty on purpose. Read the diff.`)), W(e, t);
		};
		K(D, (e) => {
			V(l).status === "retired" && e(O);
		});
		var ne = z(D, 2), re = (e) => {
			var t = jd(), n = R(t);
			B(() => G(n, `Accept is blocked: ${V(l).accept_blocked ?? ""}`)), W(e, t);
		};
		K(ne, (e) => {
			V(l).accept_blocked && e(re);
		});
		var ie = z(ne, 2), ae = (e) => {
			W(e, Md());
		};
		K(ie, (e) => {
			V(p) && e(ae);
		});
		var oe = z(ie, 2), se = (e) => {
			var t = Fd(), n = I(t), r = R(n), i = z(n, 2), a = (e) => {
				var t = Pd();
				q(t, 21, () => V(A).days, (e) => e.day, (e, t) => {
					var n = Nd(), r = I(n), i = R(r, !0), a = R(z(r, 2), !0);
					j(n), B((e) => {
						G(i, V(t).day), G(a, e);
					}, [() => ec(V(t).count, "reflection")]), W(e, n);
				}), j(t), W(e, t);
			};
			K(i, (e) => {
				V(b) && e(a);
			}), j(t), B((e) => {
				Y(n, "aria-expanded", V(b)), G(r, `${V(b) ? "Hide" : "Show"} ${e ?? ""}`);
			}, [() => ec(V(A).count, "source")]), H("click", n, () => F(b, !V(b))), W(e, t);
		};
		K(oe, (e) => {
			V(A).count > 0 && e(se);
		});
		var ge = z(oe, 2), _e = (e) => {
			var t = Id(), n = I(t), r = R(n), i = z(n, 2);
			j(t), B(() => G(r, `Requested: ${V(_) ?? ""}`)), H("click", i, pe), W(e, t);
		};
		K(ge, (e) => {
			V(_) && e(_e);
		});
		var ye = z(ge, 2), Se = I(ye);
		let Ce;
		var we = z(Se, 2);
		let Te;
		j(ye);
		var Ee = z(ye, 2), De = (e) => {
			var t = Fr(), n = L(t), r = (e) => {
				var t = Ld(), n = R(t, !0);
				B(() => G(n, V(l).body)), W(e, t);
			}, i = (e) => {
				vu(e, { get text() {
					return V(l).body;
				} });
			};
			K(n, (e) => {
				V(l).artifact_type === "rule" ? e(r) : e(i, -1);
			}), W(e, t);
		}, Oe = (e) => {
			Sd(e, { get text() {
				return V(u);
			} });
		};
		K(Ee, (e) => {
			V(y) === "proposal" ? e(De) : e(Oe, -1);
		}), j(E), j(i);
		var ke = z(i, 2), Ae = I(ke), je = (e) => {
			var t = Bd(), n = z(I(t), 2);
			at(n), Y(n, "maxlength", r);
			var i = z(n, 2), a = I(i), o = R(a), s = z(a, 4), c = (e) => {
				var t = Rd(), n = R(t);
				B(() => G(n, `Drafter is revising... ${V(T) ?? ""}s`)), W(e, t);
			}, l = (e) => {
				var t = zd(), n = L(t), r = z(n, 2);
				B((e) => r.disabled = e, [() => V(S).trim().length === 0]), H("click", n, me), H("click", r, he), W(e, t);
			};
			K(s, (e) => {
				V(C) ? e(c) : e(l, -1);
			}), j(i), j(t), B(() => {
				n.disabled = V(C), G(o, `${V(S).length ?? ""} / 4000`);
			}), Fi(n, () => V(S), (e) => F(S, e)), W(e, t);
		};
		K(Ae, (e) => {
			V(x) && e(je);
		});
		var Me = z(Ae, 2), Ne = I(Me), Pe = (e) => {
			var t = Vd(), n = R(t, !0);
			B(() => {
				t.disabled = !V(be), Y(t, "title", V(be) ? void 0 : V(xe)), G(n, V(l).status === "retired" ? "Accept retirement" : "Accept proposal");
			}), H("click", t, ce), W(e, t);
		};
		K(Ne, (e) => {
			na || e(Pe);
		});
		var Fe = z(Ne, 2), Ie = z(Fe, 2), Le = (e) => {
			var t = Hd();
			B(() => t.disabled = V(C) || V(ve) === null), H("click", t, le), W(e, t);
		};
		K(Ie, (e) => {
			na || e(Le);
		});
		var Re = z(Ie, 2), ze = z(Re, 4), Be = z(I(ze), 2);
		q(Be, 21, () => n, Yr, (e, t) => {
			var n = Ud(), r = R(n, !0), i = {};
			B(() => {
				G(r, V(t)), i !== (i = V(t)) && (n.value = (n.__value = i) ?? "");
			}), W(e, n);
		}), j(Be), Si(Be), j(ze);
		var Ve = z(ze, 2);
		j(Me), j(ke), B(() => {
			G(s, V(l).pattern), G(d, V(l).artifact_type), J(v, 1, `chip ${V(k).cls ?? ""}`, "svelte-57b3fn"), G(w, V(k).label), te = vi(E, "", te, { "padding-bottom": `${V(ee)}px` }), Y(Se, "aria-selected", V(y) === "proposal"), Ce = J(Se, 1, "svelte-57b3fn", null, Ce, { active: V(y) === "proposal" }), Y(we, "aria-selected", V(y) === "diff"), Te = J(we, 1, "svelte-57b3fn", null, Te, { active: V(y) === "diff" }), Fe.disabled = V(C) || V(f) === null || V(ve) === null || V(l).status === "retired", Y(Fe, "title", V(l).status === "retired" ? "A retirement has no artifact to revise; reject it or rehome instead." : V(f) === null ? "Refresh this proposal before requesting changes." : void 0), Re.disabled = V(C) || V(ve) === null || V(l).live, Y(Re, "title", V(l).live ? "This pattern is live. Reject the branch, or retire the artifact in Artifacts." : void 0), Be.disabled = V(C), Ve.disabled = V(C) || V(ve) === null;
		}), H("click", Se, () => F(y, "proposal")), H("click", we, () => F(y, "diff")), H("click", Fe, fe), H("click", Re, ue), Ci(Be, () => V(m), (e) => F(m, e)), H("click", Ve, de), Bi(ke, "clientHeight", (e) => F(ee, e)), W(e, t);
	}, ze = (e) => {
		W(e, Gd());
	};
	K(Fe, (e) => {
		V(h) ? e(Ie) : V(g) ? e(Le, 1) : V(l) ? e(Re, 2) : e(ze, -1);
	}), j(Pe), j(Ee);
	var Be = z(Ee, 2), Ve = I(Be), He = R(z(I(Ve), 2), !0);
	we(4), j(Ve);
	var Ue = z(Ve, 2), Ke = I(Ue), qe = (e) => {
		W(e, Kd());
	}, Je = (e) => {
		var t = Yd(), n = z(L(t), 2);
		q(n, 21, () => V(o), (e) => e.pattern, (e, t) => {
			var n = Jd(), i = I(n), a = I(i), o = R(a, !0), l = z(a, 2), u = R(l, !0), d = z(l, 2), f = (e) => {
				W(e, qd());
			};
			K(d, (e) => {
				V(t).hasProposal && e(f);
			}), j(i);
			var p = z(i, 2), m = R(p, !0), h = z(p, 2), g = I(h);
			Ai(g), Y(g, "maxlength", r);
			var _ = z(g, 2), v = I(_), y = (e) => {
				W(e, Pr("Working..."));
			}, b = /* @__PURE__ */ M(() => V(c).has(V(t).pattern)), x = (e) => {
				W(e, Pr("Open proposal"));
			}, S = (e) => {
				W(e, Pr("Create proposal"));
			};
			K(v, (e) => {
				V(b) ? e(y) : V(t).hasProposal ? e(x, 1) : e(S, -1);
			}), j(_), j(h), j(n), B((e, n, r, i) => {
				G(o, V(t).pattern), G(u, e), G(m, V(t).reason), ji(g, n), g.disabled = r, _.disabled = i;
			}, [
				() => ec(V(t).evidenceCount, "reflection"),
				() => gd(s, V(t).pattern),
				() => V(c).has(V(t).pattern),
				() => V(c).has(V(t).pattern) || V(C)
			]), H("input", g, (e) => ge(V(t).pattern, e.currentTarget.value)), H("click", _, () => _e(V(t).pattern)), W(e, n);
		}), j(n), W(e, t);
	};
	K(Ke, (e) => {
		V(o).length === 0 ? e(qe) : e(Je, -1);
	}), j(Ue), j(Be), B(() => {
		Te.disabled = V(C), G(ke, V(i).length), G(He, V(o).length);
	}), H("click", Te, re), W(e, Se), Ge();
}
wr([
	"click",
	"keydown",
	"input"
]);
//#endregion
//#region ../../packages/core/src/lesson-curation-ui.ts
var $d = { observation: null }, ef = /* @__PURE__ */ new Set([
	"CURATION_CONFLICT",
	"CAPTURE_EXISTS",
	"SOURCE_CONFLICT",
	"SCOPE_CONFLICT"
]), tf = [
	"idle",
	"editing",
	"saving",
	"saved",
	"conflict",
	"unknown",
	"purged",
	"error"
], nf = [
	"saved",
	"queued",
	"archived",
	"missing",
	"changed",
	"conflict",
	"invalid",
	"purged"
], rf = [
	"capture",
	"edit",
	"important",
	"acknowledge-source",
	"purge"
], af = /^[A-Za-z0-9._:-]{1,128}$/, of = [
	"kind",
	"quote",
	"reference",
	"quoteRedacted",
	"captureSessionId",
	"sourceConversationId",
	"sourceRowId",
	"sourceAgentId"
];
function sf() {
	return {
		generation: 0,
		gate: "unverified",
		needsFreshDetail: !1,
		expectedInstallation: null,
		address: null,
		target: null,
		mode: null,
		loaded: null,
		history: null,
		base: null,
		draft: null,
		pending: null,
		unresolved: [],
		tombstones: [],
		tombstonesSaturated: !1,
		resolutions: [],
		blocked: null,
		phase: "idle",
		error: null
	};
}
function cf(e) {
	let { draft: t, base: n } = e;
	return t === null || n === null ? !1 : t.text !== n.text || !Vp(t.source, n.source);
}
function lf(e) {
	return e.loaded !== null && e.base !== null && e.loaded.revision > e.base.revision;
}
function uf(e, t, n = $d) {
	if (!$f(t)) return e;
	if (t.type === "hydrate" || t.type === "restore") return e.target !== null || e.pending !== null || e.unresolved.length > 0 || e.tombstones.length > 0 || e.tombstonesSaturated ? {
		...e,
		error: Ep("activeImport")
	} : t.type === "hydrate" ? Xf(e, t.snapshot) : Qf(e, t.state);
	if (t.type === "disconnect") return {
		...e,
		gate: e.gate === "mismatch" ? "mismatch" : "unverified",
		needsFreshDetail: e.target !== null,
		generation: e.generation + 1,
		loaded: null,
		history: null
	};
	if (t.type === "verify-store") return Bf(e, n.observation);
	if (t.type === "store-resolved") {
		if (!Rp(t.resolution)) return {
			...e,
			error: Ep("resolution")
		};
		let r = n.observation;
		return !r || !kp(r.binding, t.resolution.location) || r.installationId !== t.resolution.installation.id ? e : Bf(e, r);
	}
	if (t.type === "attempt-outcome") return Uf(e, t, n.attempt);
	if (e.gate === "mismatch" && !["receipt", "rejected"].includes(t.type)) return e;
	if ([
		"loaded",
		"detail-missing",
		"history-loaded",
		"read-failed",
		"receipt",
		"rejected"
	].includes(t.type)) {
		if (!Vf(t, n)) return e;
		if (t.type === "receipt" || t.type === "rejected") {
			let r = e.pending?.requestId === t.requestId ? e.pending : e.unresolved.find((e) => e.requestId === t.requestId);
			if (!r || !jp(r, t.target) || r === e.pending && e.pending.generation !== t.generation) return e;
			let i = Ff(r) ?? (r === e.pending ? e.expectedInstallation : null);
			if (i !== null && i !== n.result.installationId || t.type === "rejected" && t.code === "INSTALLATION_MISMATCH") return e.pending === r ? zf(e) : e;
			if (t.type === "rejected" && Ff(r) === null) return e;
			e = Hf(e, t, n.result);
		} else {
			if (!("target" in t) || !("generation" in t) || !Ef(e, t.generation, t.target) || !Rf(e, n.observation) || e.gate === "unverified") return e;
			if (n.result.installationId !== e.expectedInstallation) return zf(e);
		}
	}
	if ([
		"submit",
		"rebase",
		"edit-text",
		"edit-source"
	].includes(t.type) && (e.gate !== "ready" || !Rf(e, n.observation))) return {
		...e,
		error: Lp()
	};
	switch (t.type) {
		case "open-capture":
		case "open-lesson":
		case "close": return Bf(gf(e, t), n.observation);
		case "stay": return e.blocked === null ? e : {
			...e,
			blocked: null
		};
		case "discard": return Bf(vf(e), n.observation);
		case "rebase": return yf(e);
		case "edit-text": return bf(e, t.text);
		case "edit-source": return xf(e, t.source);
		case "submit": return Cf(e, t.requestId, t.intent);
		case "loaded": return Df(e, t);
		case "detail-missing": return e.mode === "capture" ? {
			...e,
			gate: "ready",
			needsFreshDetail: !1,
			loaded: null,
			history: null,
			error: null
		} : {
			...e,
			error: Ep("missingDetail")
		};
		case "history-loaded": return !Ef(e, t.generation, t.target) || !Array.isArray(t.revisions) ? e : {
			...e,
			history: t.revisions
		};
		case "read-failed": return !Ef(e, t.generation, t.target) || !rp(t.code) ? e : {
			...e,
			error: {
				code: t.code,
				fields: []
			},
			phase: e.pending === null ? "error" : e.phase
		};
		case "receipt": return kf(e, t);
		case "rejected": return jf(e, t);
		default: return e;
	}
}
function df(e, t, n = $d) {
	if (e.phase === "purged" || e.target !== null && Fp(e, e.target)) throw new La("PURGED");
	let r = e.pending;
	if (r === null || r.requestId !== t) throw new La("INVALID_INPUT", ["requestId"]);
	if (r.mutation === null) throw new La("INVALID_INPUT", ["pending"]);
	if (e.gate === "mismatch") throw new La("INSTALLATION_MISMATCH");
	if (e.gate !== "ready" || !Rf(e, n.observation) || Ip(e, r)) throw new La("INSTALLATION_MISMATCH", ["authority"]);
	let i = Xp(r.mutation), a = Ff(r);
	if (i.binding.kind === "installation") return {
		mutation: i,
		precondition: {
			kind: "installation",
			id: i.binding.id
		}
	};
	if (a !== null) {
		if (!n.observation?.pinnedLocationRetry) throw new La("INSTALLATION_MISMATCH", ["pinnedLocationRetry"]);
		return {
			mutation: i,
			precondition: {
				kind: "installation",
				id: a
			}
		};
	}
	if (e.expectedInstallation !== null || e.phase !== "saving" || n.observation?.installationId !== null) throw new La("INSTALLATION_MISMATCH", ["origin"]);
	return {
		mutation: i,
		precondition: {
			kind: "uninitialized",
			locationId: i.binding.id
		}
	};
}
function ff(e) {
	let t = e.target !== null && (e.mode === "existing" || e.pending !== null) && e.phase !== "purged";
	return {
		version: 4,
		expectedInstallation: t ? e.expectedInstallation : null,
		address: t && e.address ? { ...e.address } : null,
		target: t && e.target ? Wp(e.target) : null,
		mode: t ? e.mode : null,
		pendingRequestId: t && e.pending ? e.pending.requestId : null,
		pendingIdentity: t && e.pending ? Gp(e.pending) : null,
		unresolved: e.unresolved.map(Gp),
		tombstones: e.tombstones.map(Wp),
		tombstonesSaturated: e.tombstonesSaturated,
		resolutions: e.resolutions.map(Bp)
	};
}
function pf(e) {
	let t = mf(e);
	return (e.gate !== "ready" || e.target !== null && Ip(e, e.target)) && (t.loaded = null, t.history = null, t.base = null, t.draft = null, t.blocked = null), t.pending && (t.pending.mutation = null), t;
}
function mf(e) {
	return JSON.parse(JSON.stringify(e));
}
var hf = class {
	#e = sf();
	#t = null;
	#n = null;
	#r = /* @__PURE__ */ new Map();
	get state() {
		return pf(this.#e);
	}
	get dirty() {
		return cf(this.#e);
	}
	get sending() {
		let e = this.#e.pending;
		if (e === null) return !1;
		for (let t of this.#r.values()) if (t.requestId === e.requestId) return !0;
		return !1;
	}
	connect(e) {
		for (let { epoch: e, ...t } of this.#r.values()) this.#i(t, { kind: "unknown" });
		this.#r.clear(), this.#t = e, this.#n = null, this.#e = uf(this.#e, { type: "disconnect" });
	}
	observe(e) {
		this.#t !== null && e.connectionEpoch === this.#t && sp(e.binding) && (e.installationId === null || ja.test(e.installationId)) && (this.#n = {
			...e,
			binding: { ...e.binding }
		}, this.#e = uf(this.#e, { type: "verify-store" }, { observation: this.#n }));
	}
	dispatch(e, t) {
		(e.type === "hydrate" || e.type === "restore" || e.type === "disconnect") && (this.#n = null), this.#e = uf(this.#e, e, {
			observation: this.#n,
			result: t
		});
	}
	prepare(e) {
		return df(this.#e, e, { observation: this.#n });
	}
	beginAttempt(e) {
		let t = this.prepare(e), n = this.#e.pending;
		if (this.#t === null || n === null) throw new La("INSTALLATION_MISMATCH", ["authority"]);
		for (let t of this.#r.values()) if (t.requestId === e) throw new La("INVALID_INPUT", ["inFlight"]);
		if (this.#r.size > 64) throw new La("INVALID_INPUT", ["attempts"]);
		let r = Object.freeze(Object.create(null)), i = t.precondition.kind === "installation" ? {
			kind: "installation",
			id: t.precondition.id
		} : {
			kind: "uninitialized",
			locationId: t.precondition.locationId
		};
		return this.#r.set(r, {
			epoch: this.#t,
			generation: n.generation,
			requestId: e,
			target: Wp(n),
			precondition: i,
			origin: Ff(n) ?? this.#e.expectedInstallation,
			afterUnknown: this.#e.phase === "unknown"
		}), {
			token: r,
			prepared: t
		};
	}
	finishAttempt(e, t) {
		let n = this.#r.get(e);
		if (n === void 0 || n.epoch !== this.#t) return;
		this.#r.delete(e);
		let { epoch: r, ...i } = n;
		$f(t) && t.kind === "success" ? this.#a(i, t) : this.#i(i, $f(t) ? t : { kind: "unknown" });
	}
	#i(e, t) {
		let n = {
			type: "attempt-outcome",
			generation: e.generation,
			requestId: e.requestId,
			target: Wp(e.target),
			outcome: t
		};
		this.#e = uf(this.#e, n, {
			observation: this.#n,
			attempt: e
		});
	}
	#a(e, t) {
		let n = Kf(e, t.receipt), r = t.store, i = $f(r) && typeof r.installationId == "string" && ja.test(r.installationId) && typeof r.locationId == "string" && Na.test(r.locationId), a = i && (e.precondition.kind === "installation" ? r.installationId === e.precondition.id : r.locationId === e.precondition.locationId);
		if (n === null || this.#t === null || !i || !a && e.origin === null) {
			this.#i(e, { kind: "unknown" });
			return;
		}
		let o = Wp(e.target), s = {
			type: "receipt",
			generation: e.generation,
			requestId: e.requestId,
			target: o,
			receipt: n
		}, c = {
			operation: "mutation",
			connectionEpoch: this.#t,
			generation: e.generation,
			target: o,
			requestId: e.requestId,
			installationId: r.installationId
		};
		this.#e = uf(this.#e, s, {
			observation: this.#n,
			result: c
		});
		let l = this.#e.pending;
		l !== null && l.requestId === e.requestId && l.generation === e.generation && this.#e.phase === "saving" && this.#i(e, { kind: "unknown" });
	}
	snapshot() {
		return ff(this.#e);
	}
	exportForRestore() {
		return mf(this.#e);
	}
};
function gf(e, t) {
	return hp(t) ? cf(e) ? {
		...e,
		blocked: Jp(t)
	} : _f(e, t) : {
		...e,
		error: Ep("navigation")
	};
}
function _f(e, t) {
	if (t.type !== "close" && e.tombstonesSaturated) return {
		...e,
		blocked: null,
		error: Dp("tombstones")
	};
	if (e.pending !== null && e.unresolved.length >= 64) return {
		...e,
		blocked: null,
		error: Dp("unresolved")
	};
	let n = e.generation + 1, r = e.pending === null ? e.unresolved : [...e.unresolved, Gp(e.pending)], i = {
		...sf(),
		generation: n,
		unresolved: r,
		tombstones: e.tombstones,
		tombstonesSaturated: e.tombstonesSaturated,
		resolutions: e.resolutions
	};
	if (t.type === "close") return i;
	let a = t.type === "open-capture", o = a ? {
		world: t.scope.world,
		kind: "capture",
		id: t.recordId
	} : { ...t.key }, s = {
		scope: Up(t.scope),
		binding: { ...t.binding },
		key: o
	}, c = a ? "capture" : "existing";
	if (i.expectedInstallation = If(s, i.resolutions), i.address = { ...t.binding }, i.needsFreshDetail = !a, Fp(i, s)) return {
		...i,
		target: s,
		mode: c,
		phase: "purged"
	};
	if (Ip(i, s)) return {
		...i,
		target: s,
		mode: c,
		phase: "error",
		error: Lp()
	};
	if (!a) return {
		...i,
		target: s,
		mode: c
	};
	let l = { ...t.source };
	return {
		...i,
		target: s,
		mode: c,
		base: {
			revision: 0,
			text: "",
			important: !1,
			source: l
		},
		draft: {
			text: "",
			source: { ...l }
		}
	};
}
function vf(e) {
	return e.blocked === null ? e.draft === null || e.base === null || e.phase === "purged" ? e : {
		...e,
		draft: {
			text: e.base.text,
			source: e.base.source === null ? null : { ...e.base.source }
		},
		error: null,
		phase: e.pending === null ? "idle" : e.phase
	} : _f(e, e.blocked);
}
function yf(e) {
	if (e.mode !== "existing" || e.pending !== null || e.draft === null || e.loaded === null || !lf(e)) return e;
	let t = {
		...e,
		base: Hp(e.loaded),
		error: null
	};
	return {
		...t,
		phase: cf(t) ? "editing" : "idle"
	};
}
function bf(e, t) {
	return e.draft === null || e.phase === "purged" ? e : typeof t != "string" || !Ba(t) || Ra(t) > 65536 ? {
		...e,
		error: Ep("text")
	} : Sf({
		...e,
		draft: {
			...e.draft,
			text: t
		},
		error: null
	});
}
function xf(e, t) {
	return e.mode !== "capture" || e.draft === null || e.pending !== null || e.phase === "purged" ? e : mp(t) ? Sf({
		...e,
		draft: {
			...e.draft,
			source: { ...t }
		},
		error: null
	}) : {
		...e,
		error: Ep("source")
	};
}
function Sf(e) {
	return e.pending === null ? {
		...e,
		phase: cf(e) ? "editing" : "idle"
	} : e;
}
function Cf(e, t, n) {
	if (e.pending !== null || e.phase === "purged" || e.blocked !== null) return e;
	if (e.target === null) return {
		...e,
		error: Ep("target")
	};
	if (Fp(e, e.target)) return {
		...e,
		error: {
			code: "PURGED",
			fields: []
		}
	};
	if (Ip(e, e.target)) return {
		...e,
		error: Lp()
	};
	if (typeof t != "string" || !Ma.test(t) || e.unresolved.some((e) => e.requestId === t)) return {
		...e,
		error: Ep("requestId")
	};
	let r = wf(e, n);
	if ("problems" in r) return {
		...e,
		error: {
			code: "INVALID_INPUT",
			fields: r.problems
		}
	};
	let i = e.expectedInstallation === null ? e.target : {
		scope: Up(e.target.scope),
		key: { ...e.target.key },
		binding: {
			kind: "installation",
			id: e.expectedInstallation
		}
	}, a = {
		requestId: t,
		binding: { ...i.binding },
		scope: Up(i.scope),
		key: { ...i.key },
		expectedRevision: r.expectedRevision,
		change: r.change
	};
	if (Ra(JSON.stringify(a)) > 16384) return {
		...e,
		error: Ep("$")
	};
	let o = {
		...Gp({
			requestId: t,
			...i
		}),
		generation: e.generation,
		mutation: a
	};
	return {
		...e,
		target: i,
		pending: o,
		phase: "saving",
		error: null
	};
}
function wf(e, t) {
	if (!$f(t)) return { problems: ["intent"] };
	let { base: n, draft: r, mode: i } = e;
	if (t.kind === "save") {
		if (r === null || n === null) return { problems: ["draft"] };
		let e = Tf(r.text, "text", Ea);
		if (i === "capture") {
			let t = r.source;
			return t === null ? { problems: ["source"] } : (e.push(...Tf(t.quote, "source.quote", Da)), e.push(...Tf(t.reference, "source.reference", Oa)), t.quote === null && t.reference === null && e.push("source"), e.length > 0 ? { problems: e } : {
				change: {
					kind: "capture",
					text: r.text,
					source: { ...t }
				},
				expectedRevision: 0
			});
		}
		return e.length > 0 ? { problems: e } : {
			change: {
				kind: "edit",
				text: r.text
			},
			expectedRevision: n.revision
		};
	}
	return i !== "existing" || n === null ? { problems: ["intent"] } : t.kind === "important" ? typeof t.value == "boolean" ? {
		change: {
			kind: "important",
			value: t.value
		},
		expectedRevision: n.revision
	} : { problems: ["intent.value"] } : t.kind === "acknowledge-source" ? typeof t.digest != "string" || !Na.test(t.digest) ? { problems: ["intent.digest"] } : {
		change: {
			kind: "acknowledge-source",
			digest: t.digest
		},
		expectedRevision: n.revision
	} : t.kind === "purge" ? t.confirmed === !0 ? {
		change: {
			kind: "purge",
			confirmed: !0
		},
		expectedRevision: n.revision
	} : { problems: ["intent.confirmed"] } : { problems: ["intent"] };
}
function Tf(e, t, n) {
	return e === null || Ba(e) && Va(e) && Ra(e) <= n ? [] : [t];
}
function Ef(e, t, n) {
	return t === e.generation && e.target !== null && e.phase !== "purged" && (e.gate === "ready" || e.gate === "reading") && Np(e, n, e.target) && !Fp(e, e.target) && !Ip(e, e.target);
}
function Df(e, t) {
	if (!Ef(e, t.generation, t.target) || !e.target) return e;
	let n = t.view;
	if (!$f(n) || !tp(n.revision)) return e;
	if (!Op(n.key, e.target.key)) return Of(e, "INVALID_INPUT", "view.key");
	if (!Ap(n.scope, e.target.scope)) return Of(e, "SCOPE_CONFLICT", "view.scope");
	if (n.sourceStatus === "purged") return qf(e, e.target);
	let r = Math.max(e.loaded?.revision ?? -1, e.base?.revision ?? -1);
	if (n.revision < r) return e;
	if (e.base === null || e.pending === null && !cf(e)) {
		let t = Hp(n);
		return {
			...e,
			mode: "existing",
			gate: "ready",
			needsFreshDetail: !1,
			loaded: n,
			base: t,
			draft: {
				text: t.text,
				source: null
			},
			phase: e.phase === "error" && e.pending === null ? "idle" : e.phase,
			error: e.pending === null ? null : e.error
		};
	}
	return {
		...e,
		gate: "ready",
		needsFreshDetail: !1,
		loaded: n,
		error: null
	};
}
function Of(e, t, n) {
	return {
		...e,
		error: {
			code: t,
			fields: [n]
		},
		phase: e.pending === null ? "error" : e.phase
	};
}
function kf(e, t) {
	let n = t.receipt;
	if (!$f(n) || n.requestId !== t.requestId) return e;
	let r = e.pending, i = r !== null && t.generation === r.generation && r.requestId === t.requestId && Np(e, t.target, r), a = Nf(e, t.requestId, t.target) >= 0;
	return !i && !a ? e : n.state !== "unknown" && !Op($f(t.target) ? t.target.key : null, n.key) ? i ? Of(e, "INVALID_INPUT", "receipt.key") : {
		...e,
		error: Ep("receipt.key")
	} : a ? Mf(e, t.requestId, t.target, n) ?? e : r === null ? e : n.state === "unknown" ? {
		...e,
		phase: "unknown",
		error: null
	} : n.state === "purged" ? qf(e, r) : n.state !== "committed" || !tp(n.revision) ? e : Af(e, r, n.revision);
}
function Af(e, t, n) {
	let r = t.mutation?.change ?? null;
	if (r?.kind === "purge") return qf(e, t);
	let i = e.base, a = e.draft;
	i !== null && r !== null && n > i.revision && (i = {
		...i,
		revision: n
	}, (r.kind === "capture" || r.kind === "edit") && (i.text = r.text), r.kind === "important" && (i.important = r.value)), e.mode === "capture" && (i !== null && (i = {
		...i,
		source: null
	}), a !== null && (a = {
		...a,
		source: null
	}));
	let o = {
		...e,
		mode: "existing",
		base: i,
		draft: a,
		pending: null,
		error: null
	};
	return {
		...o,
		phase: cf(o) ? "editing" : "saved"
	};
}
function jf(e, t) {
	if (!rp(t.code)) return e;
	let n = Mf(e, t.requestId, t.target, t.code === "PURGED" ? "purged" : "rejected");
	if (n !== null) return n;
	let r = e.pending;
	if (r === null || t.generation !== r.generation || r.requestId !== t.requestId || !Np(e, t.target, r)) return e;
	if (t.code === "PURGED") return qf(e, r);
	let i = Array.isArray(t.fields) ? t.fields.filter((e) => typeof e == "string") : [];
	return {
		...e,
		pending: null,
		phase: ef.has(t.code) ? "conflict" : "error",
		error: {
			code: t.code,
			fields: i
		}
	};
}
function Mf(e, t, n, r) {
	let i = Nf(e, t, n);
	if (i < 0) return null;
	if (r !== "purged" && r !== "rejected" && r.state === "unknown") return e;
	let a = e.unresolved[i], o = {
		...e,
		unresolved: e.unresolved.filter((e, t) => t !== i)
	};
	if (!(r === "purged" || typeof r == "object" && r.state === "purged")) return o;
	if (o.target !== null && o.phase !== "purged") {
		if (Pp(o, o.target, a)) return qf(o, a);
		if (Op(o.target.key, a.key) && Mp(o.target, a) === "unknown") return Jf(Pf(o), a);
	}
	return Jf(o, a);
}
function Nf(e, t, n) {
	return e.unresolved.findIndex((r) => r.requestId === t && Np(e, n, r));
}
function Pf(e) {
	return {
		...e,
		gate: e.gate === "mismatch" ? "mismatch" : "unverified",
		needsFreshDetail: !0,
		loaded: null,
		history: null,
		blocked: null,
		phase: "error",
		error: Lp()
	};
}
function Ff(e) {
	return e.binding.kind === "installation" ? e.binding.id : e.installationId ?? null;
}
function If(e, t) {
	return e ? Ff(e) ?? t.find((t) => kp(t.location, e.binding))?.installation.id ?? null : null;
}
function Lf(e, t) {
	return kp(t.binding, e.binding) || Ff(e) !== null && Ff(e) === t.installationId;
}
function Rf(e, t) {
	return t !== null && e.target !== null && (Lf(e.target, t) || e.address !== null && kp(t.binding, e.address)) && t.installationId === e.expectedInstallation;
}
function zf(e) {
	return {
		...e,
		gate: "mismatch",
		needsFreshDetail: !0,
		generation: e.generation + (e.gate === "mismatch" ? 0 : 1),
		loaded: null,
		history: null,
		blocked: null,
		error: {
			code: "INSTALLATION_MISMATCH",
			fields: ["binding"]
		}
	};
}
function Bf(e, t) {
	if (!t || !e.target || e.phase === "purged" || !(Lf(e.target, t) || e.address !== null && kp(t.binding, e.address))) return e;
	let n = e.expectedInstallation ?? If(e.target, e.resolutions);
	if (n !== null && t.installationId !== n) return zf({
		...e,
		expectedInstallation: n
	});
	if (e.pending !== null && Ff(e.pending) === null && t.installationId !== null || n === null && e.mode === "existing" && e.base !== null) return {
		...e,
		gate: "unverified",
		loaded: null,
		history: null,
		error: Lp()
	};
	let r = t.installationId === null || e.target.binding.kind === "installation" ? e.target : {
		...e.target,
		installationId: t.installationId
	}, i = e.gate === "unverified" || e.gate === "mismatch", a = {
		...e,
		target: r,
		expectedInstallation: n ?? t.installationId,
		generation: e.generation + +(e.gate === "mismatch"),
		gate: i ? e.mode === "capture" && e.pending === null && !e.needsFreshDetail ? "ready" : "reading" : e.gate
	};
	return Fp(a, r) ? qf(a, r) : Ip(a, r) ? {
		...a,
		error: Lp()
	} : {
		...a,
		error: i ? null : e.error
	};
}
function Vf(e, t) {
	let n = t.result;
	return !n || !t.observation || n.connectionEpoch !== t.observation.connectionEpoch || !("target" in e) || !("generation" in e) || n.generation !== e.generation || !jp(n.target, e.target) ? !1 : "requestId" in e ? n.requestId === e.requestId && n.operation !== "read" : n.requestId === void 0 && n.operation === "read";
}
function Hf(e, t, n) {
	if (t.type !== "receipt" || n.installationId === null || t.receipt.requestId !== t.requestId || (t.receipt.state === "unknown" ? n.operation !== "mutation" : !Op(t.receipt.key, t.target.key))) return e;
	let r = (e) => e.requestId === t.requestId && jp(e, t.target) && Ff(e) === null ? {
		...e,
		installationId: n.installationId
	} : e, i = e.pending === null ? null : r(e.pending), a = e.unresolved.map(r);
	return i === e.pending && a.every((t, n) => t === e.unresolved[n]) ? e : i !== e.pending && i !== null && e.expectedInstallation === null ? {
		...e,
		pending: i,
		unresolved: a,
		expectedInstallation: n.installationId,
		target: e.target === null ? null : {
			...e.target,
			installationId: n.installationId
		}
	} : {
		...e,
		pending: i,
		unresolved: a
	};
}
function Uf(e, t, n) {
	if (!n || n.generation !== t.generation || n.requestId !== t.requestId || !jp(n.target, t.target)) return e;
	let r = e.pending;
	if (r === null || r.requestId !== t.requestId || r.generation !== t.generation || !jp(r, t.target)) return e;
	let i = t.outcome;
	if (!$f(i) || i.kind !== "refused" || typeof i.code != "string" || !Za.has(i.code)) return Wf(e);
	let a = i.code, o = Gf(a, Array.isArray(i.fields) ? i.fields.filter((e) => typeof e == "string" && e.length <= 128).slice(0, 32) : []), s = n.origin;
	return n.afterUnknown || e.phase === "unknown" ? a === "INSTALLATION_MISMATCH" && s !== null ? {
		...zf(e),
		phase: "unknown"
	} : {
		...e,
		phase: "unknown",
		error: e.gate === "mismatch" ? e.error : o
	} : a === "INSTALLATION_MISMATCH" ? s === null ? {
		...e,
		gate: e.gate === "mismatch" ? "mismatch" : "unverified",
		needsFreshDetail: !0,
		loaded: null,
		history: null,
		blocked: null,
		phase: "unknown",
		error: {
			code: "INSTALLATION_MISMATCH",
			fields: ["binding"]
		}
	} : {
		...zf(e),
		pending: null,
		phase: "error"
	} : a === "PURGED" ? s !== null && n.precondition.kind === "installation" && n.precondition.id === s ? qf(e, r) : Wf(e) : e.gate === "mismatch" ? {
		...e,
		pending: null,
		phase: "error"
	} : {
		...e,
		pending: null,
		phase: ef.has(a) ? "conflict" : "error",
		error: o
	};
}
function Wf(e) {
	let t = e.gate === "mismatch" || e.error?.code === "STORE_UNRESOLVED" || e.error?.code === "INSTALLATION_MISMATCH";
	return {
		...e,
		phase: "unknown",
		error: t ? e.error : null
	};
}
function Gf(e, t) {
	return rp(e) ? {
		code: e,
		fields: t
	} : {
		code: "INVALID_INPUT",
		fields: ["request"]
	};
}
function Kf(e, t) {
	if (!$f(t) || t.requestId !== e.requestId) return null;
	let { startedAt: n, finishedAt: r } = t;
	if (typeof n != "string" || typeof r != "string") return null;
	if (t.state === "purged") return {
		state: "purged",
		requestId: e.requestId,
		key: { ...e.target.key },
		startedAt: n,
		finishedAt: r
	};
	let i = t.result;
	if (t.state !== "completed" || !$f(i) || typeof t.payloadHash != "string" || !tp(i.revision) || typeof i.changed != "boolean" || !$f(i.key)) return null;
	let a = i.key;
	return {
		state: "committed",
		requestId: e.requestId,
		payloadHash: t.payloadHash,
		key: {
			world: a.world,
			kind: a.kind,
			id: a.id
		},
		revision: i.revision,
		changed: i.changed,
		startedAt: n,
		finishedAt: r
	};
}
function qf(e, t) {
	return Jf({
		...e,
		loaded: null,
		history: null,
		base: null,
		draft: null,
		pending: null,
		blocked: null,
		phase: "purged",
		error: null
	}, t);
}
function Jf(e, t) {
	return Fp(e, t) ? e : e.tombstones.length >= 256 ? {
		...e,
		tombstonesSaturated: !0,
		error: Dp("tombstones")
	} : {
		...e,
		tombstones: [...e.tombstones, Wp(t)]
	};
}
var Yf = [
	"version",
	"target",
	"mode",
	"pendingRequestId",
	"unresolved",
	"tombstones",
	"tombstonesSaturated",
	"resolutions"
];
function Xf(e, t) {
	let n = {
		...e,
		error: Ep("snapshot")
	};
	if (!$f(t) || !ep(t, t.version === 4 ? [
		...Yf,
		"expectedInstallation",
		"pendingIdentity",
		"address"
	] : Yf) || t.version !== 3 && t.version !== 4 || typeof t.tombstonesSaturated != "boolean") return n;
	let r = zp(t.resolutions);
	if (r === null) return n;
	let i = t.target;
	if (i !== null && !dp(i)) return n;
	let a = t.version === 4 ? t.expectedInstallation : If(i, r);
	if (!fp(a, i)) return n;
	let o = t.version === 4 ? t.address : i?.binding ?? null;
	if ((i === null ? o !== null : !sp(o)) || !pp(t.mode, i)) return n;
	let s = t.pendingRequestId;
	if (s !== null && (i === null || !np(s)) || t.version === 4 && s === null && t.pendingIdentity !== null || i !== null && t.mode === "capture" && s === null) return n;
	let c = wp(t.unresolved), l = Tp(t.tombstones);
	if (c === null || l === null || s !== null && c.some((e) => e.requestId === s)) return n;
	let u = e.generation + 1, d = {
		...sf(),
		generation: u,
		unresolved: c,
		tombstones: l,
		tombstonesSaturated: t.tombstonesSaturated,
		needsFreshDetail: i !== null,
		expectedInstallation: a,
		address: o === null ? null : { ...o },
		resolutions: r
	};
	if (i === null) return d;
	if (Fp(d, i)) return n;
	let f = Wp(i), p = t.version === 4 ? t.pendingIdentity : s === null ? null : {
		requestId: s,
		...f
	};
	if (s === null ? p !== null : !xp(p) || p.requestId !== s || !jp(p, f)) return n;
	let m = p === null ? null : {
		...Gp(p),
		generation: u,
		mutation: null
	};
	if (m !== null && a !== null && Ff(m) !== null && Ff(m) !== a) return n;
	let h = {
		...d,
		target: f,
		mode: t.mode,
		pending: m
	};
	return Ip(h, f) ? {
		...h,
		phase: m ? "unknown" : "error",
		error: Lp()
	} : {
		...h,
		phase: m ? "unknown" : "idle"
	};
}
var Zf = [
	"generation",
	"target",
	"mode",
	"loaded",
	"history",
	"base",
	"draft",
	"pending",
	"unresolved",
	"tombstones",
	"tombstonesSaturated",
	"resolutions",
	"blocked",
	"phase",
	"error"
];
function Qf(e, t) {
	let n = {
		...e,
		error: Ep("state")
	};
	if (!$f(t) || !ep(t, Object.hasOwn(t, "gate") ? [
		...Zf,
		"gate",
		"needsFreshDetail",
		"expectedInstallation",
		"address"
	] : Zf)) return n;
	let r = t;
	if (!tp(r.generation) || !tf.includes(r.phase) || typeof r.tombstonesSaturated != "boolean" || r.target !== null && !dp(r.target)) return n;
	let i = r.target;
	if (!pp(r.mode, i)) return n;
	let a = wp(r.unresolved), o = Tp(r.tombstones), s = zp(r.resolutions);
	if (a === null || o === null || s === null) return n;
	let c = Object.hasOwn(r, "expectedInstallation") ? r.expectedInstallation : If(i, s);
	if (!fp(c, i)) return n;
	let l = Object.hasOwn(r, "address") ? r.address : i?.binding ?? null;
	if ((i === null ? l !== null : !sp(l)) || r.loaded !== null && (i === null || !gp(r.loaded) || !Op(r.loaded.key, i.key) || !Ap(r.loaded.scope, i.scope)) || r.history !== null && !(i !== null && Array.isArray(r.history) && r.history.every(_p)) || r.base !== null && !vp(r.base, r.mode) || r.draft !== null && !yp(r.draft, r.mode) || r.draft !== null && r.base === null || r.blocked !== null && !hp(r.blocked) || r.error !== null && !bp(r.error) || r.pending !== null && !(i !== null && Sp(r.pending, i))) return n;
	let u = r.pending;
	if (u !== null && c !== null && Ff(u) !== null && Ff(u) !== c || u !== null && a.some((e) => e.requestId === u.requestId)) return n;
	let d = r.phase === "purged";
	if (d && (r.draft !== null || r.base !== null || r.loaded !== null || r.history !== null || r.pending !== null)) return n;
	let f = {
		...sf(),
		tombstones: o,
		unresolved: a,
		resolutions: s
	};
	if (d) {
		if (i === null || !Fp(f, i) && !o.some((e) => jp(e, i)) && !r.tombstonesSaturated) return n;
	} else if (i !== null && Fp(f, i)) return n;
	let p = Math.max(e.generation, r.generation) + 1, m = u === null ? null : {
		...Gp(u),
		generation: p,
		mutation: null
	}, h = r.error;
	return {
		generation: p,
		gate: "unverified",
		needsFreshDetail: i !== null,
		expectedInstallation: c,
		address: l === null ? null : { ...l },
		target: i === null ? null : Wp(i),
		mode: r.mode,
		loaded: null,
		history: null,
		base: r.base === null ? null : Kp(r.base),
		draft: r.draft === null ? null : qp(r.draft),
		pending: m,
		unresolved: a,
		tombstones: o,
		tombstonesSaturated: r.tombstonesSaturated,
		resolutions: s,
		blocked: r.blocked === null ? null : Jp(r.blocked),
		phase: m === null ? r.phase : "unknown",
		error: i !== null && !d && Ip(f, i) ? Lp() : h === null ? null : {
			code: h.code,
			fields: [...h.fields]
		}
	};
}
function $f(e) {
	if (typeof e != "object" || !e || Array.isArray(e)) return !1;
	let t = Object.getPrototypeOf(e);
	return t === Object.prototype || t === null;
}
function ep(e, t) {
	return $f(e) ? Object.keys(e).length === t.length && t.every((t) => Object.hasOwn(e, t)) : !1;
}
function tp(e) {
	return typeof e == "number" && Number.isSafeInteger(e) && e >= 0;
}
function np(e) {
	return typeof e == "string" && Ma.test(e);
}
function rp(e) {
	return typeof e == "string" && Fa.includes(e);
}
function ip(e) {
	return e === null || typeof e == "string" && Na.test(e);
}
function ap(e) {
	return e === null || typeof e == "string";
}
function op(e) {
	if (!ep(e, ["world", "project"]) || typeof e.world != "string" || !Ta.test(e.world)) return !1;
	let t = e.project;
	return ep(t, ["kind", "id"]) ? t.kind === "project" && typeof t.id == "string" && Pa.test(t.id) : ep(t, ["kind"]) && (t.kind === "world" || t.kind === "unresolved");
}
function sp(e) {
	return !ep(e, ["kind", "id"]) || typeof e.id != "string" ? !1 : e.kind === "installation" ? ja.test(e.id) : e.kind === "location" && Na.test(e.id);
}
function cp(e) {
	if (!ep(e, [
		"world",
		"kind",
		"id"
	]) || Ha(e).length > 0) return !1;
	try {
		return Ja(e), !0;
	} catch {
		return !1;
	}
}
function lp(e) {
	return op(e.scope) && sp(e.binding) && cp(e.key) && e.key.world === e.scope.world;
}
function up(e, t) {
	if (!$f(e)) return !1;
	let n = Object.hasOwn(e, "installationId");
	return n && (typeof e.installationId != "string" || !ja.test(e.installationId)) || n && $f(e.binding) && e.binding.kind === "installation" && e.installationId !== e.binding.id ? !1 : ep(e, n ? [...t, "installationId"] : t);
}
function dp(e) {
	return up(e, [
		"scope",
		"binding",
		"key"
	]) && lp(e);
}
function fp(e, t) {
	if (e !== null && (typeof e != "string" || !ja.test(e))) return !1;
	if (t === null) return e === null;
	let n = Ff(t);
	return n === null || e === n;
}
function pp(e, t) {
	return t === null ? e === null : e === "existing" || e === "capture" && t.key.kind === "capture";
}
function mp(e) {
	if (!ep(e, of) || e.kind !== "native_selection" && e.kind !== "explicit_quote" || typeof e.quoteRedacted != "boolean") return !1;
	let t = (e, t) => e === null || typeof e == "string" && Ba(e) && Ra(e) <= t;
	return !t(e.quote, 4e3) || !t(e.reference, 1e3) ? !1 : [
		e.captureSessionId,
		e.sourceConversationId,
		e.sourceRowId,
		e.sourceAgentId
	].every((e) => e === null || typeof e == "string" && af.test(e));
}
function hp(e) {
	return $f(e) ? e.type === "close" ? ep(e, ["type"]) : e.type === "open-lesson" ? ep(e, [
		"type",
		"scope",
		"binding",
		"key"
	]) && lp(e) : e.type === "open-capture" && ep(e, [
		"type",
		"scope",
		"binding",
		"recordId",
		"source"
	]) && op(e.scope) && sp(e.binding) && typeof e.recordId == "string" && ja.test(e.recordId) && mp(e.source) : !1;
}
function gp(e) {
	return ep(e, [
		"key",
		"scope",
		"revision",
		"important",
		"effectiveText",
		"originalText",
		"source",
		"sourceStatus",
		"sourceDigest",
		"baselineDigest",
		"relatedPattern",
		"created",
		"updated"
	]) && cp(e.key) && op(e.scope) && tp(e.revision) && typeof e.important == "boolean" && ap(e.effectiveText) && ap(e.originalText) && (e.source === null || mp(e.source)) && nf.includes(e.sourceStatus) && ip(e.sourceDigest) && ip(e.baselineDigest) && ap(e.relatedPattern) && typeof e.created == "string" && typeof e.updated == "string";
}
function _p(e) {
	return ep(e, [
		"revision",
		"kind",
		"at",
		"text",
		"important",
		"oldSourceDigest",
		"newSourceDigest"
	]) && tp(e.revision) && rf.includes(e.kind) && typeof e.at == "string" && ap(e.text) && (e.important === null || typeof e.important == "boolean") && ip(e.oldSourceDigest) && ip(e.newSourceDigest);
}
function vp(e, t) {
	return !ep(e, [
		"revision",
		"text",
		"important",
		"source"
	]) || !tp(e.revision) || typeof e.text != "string" || typeof e.important != "boolean" ? !1 : e.source === null || t === "capture" && mp(e.source);
}
function yp(e, t) {
	return !ep(e, ["text", "source"]) || typeof e.text != "string" || !Ba(e.text) || Ra(e.text) > 65536 ? !1 : e.source === null || t === "capture" && mp(e.source);
}
function bp(e) {
	return ep(e, ["code", "fields"]) && (rp(e.code) || e.code === "EDITOR_SATURATED" || e.code === "STORE_UNRESOLVED") && Array.isArray(e.fields) && e.fields.length <= 32 && e.fields.every((e) => typeof e == "string" && e.length <= 128);
}
function xp(e, t = []) {
	return up(e, [
		"requestId",
		"binding",
		"scope",
		"key",
		...t
	]) && np(e.requestId) && lp(e);
}
function Sp(e, t) {
	if (!xp(e, ["generation", "mutation"])) return !1;
	let n = e;
	return !tp(n.generation) || !jp(n, t) ? !1 : n.mutation === null || Cp(n.mutation, n.requestId, t);
}
function Cp(e, t, n) {
	if (!ep(e, [
		"requestId",
		"binding",
		"scope",
		"key",
		"expectedRevision",
		"change"
	]) || e.requestId !== t || !tp(e.expectedRevision) || !lp(e) || !jp(e, n)) return !1;
	let r = e.change;
	if (!$f(r)) return !1;
	switch (r.kind) {
		case "capture": return ep(r, [
			"kind",
			"text",
			"source"
		]) && typeof r.text == "string" && mp(r.source);
		case "edit": return ep(r, ["kind", "text"]) && typeof r.text == "string";
		case "important": return ep(r, ["kind", "value"]) && typeof r.value == "boolean";
		case "acknowledge-source": return ep(r, ["kind", "digest"]) && typeof r.digest == "string" && Na.test(r.digest);
		case "purge": return ep(r, ["kind", "confirmed"]) && r.confirmed === !0;
		default: return !1;
	}
}
function wp(e) {
	if (!Array.isArray(e) || e.length > 64 || !e.every((e) => xp(e))) return null;
	let t = e;
	return new Set(t.map((e) => e.requestId)).size === t.length ? t.map(Gp) : null;
}
function Tp(e) {
	return !Array.isArray(e) || e.length > 256 || !e.every((e) => dp(e)) ? null : e.map(Wp);
}
function Ep(e) {
	return {
		code: "INVALID_INPUT",
		fields: [e]
	};
}
function Dp(e) {
	return {
		code: "EDITOR_SATURATED",
		fields: [e]
	};
}
function Op(e, t) {
	return $f(e) && e.world === t.world && e.kind === t.kind && e.id === t.id;
}
function kp(e, t) {
	return $f(e) && e.kind === t.kind && e.id === t.id;
}
function Ap(e, t) {
	if (!$f(e) || e.world !== t.world || !$f(e.project)) return !1;
	let n = e.project;
	return n.kind === t.project.kind ? t.project.kind !== "project" || n.id === t.project.id : !1;
}
function jp(e, t) {
	return $f(e) && kp(e.binding, t.binding) && Ap(e.scope, t.scope) && Op(e.key, t.key);
}
function Mp(e, t) {
	let n = Ff(e), r = Ff(t);
	return n !== null && r !== null ? n === r ? "same" : "distinct" : "unknown";
}
function Np(e, t, n) {
	return jp(t, n);
}
function Pp(e, t, n) {
	return Op(t.key, n.key) && Mp(t, n) === "same";
}
function Fp(e, t) {
	return e.tombstones.some((n) => Pp(e, n, t));
}
function Ip(e, t) {
	return [...e.tombstones, ...e.unresolved].some((e) => Op(e.key, t.key) && Mp(e, t) === "unknown");
}
function Lp() {
	return {
		code: "STORE_UNRESOLVED",
		fields: ["binding"]
	};
}
function Rp(e) {
	return ep(e, ["location", "installation"]) && sp(e.location) && e.location.kind === "location" && sp(e.installation) && e.installation.kind === "installation";
}
function zp(e) {
	if (!Array.isArray(e) || e.length > 64 || !e.every(Rp)) return null;
	let t = e;
	return new Set(t.map((e) => e.location.id)).size === t.length ? t.map(Bp) : null;
}
function Bp(e) {
	return {
		location: {
			kind: "location",
			id: e.location.id
		},
		installation: {
			kind: "installation",
			id: e.installation.id
		}
	};
}
function Vp(e, t) {
	return e === null || t === null ? e === t : of.every((n) => e[n] === t[n]);
}
function Hp(e) {
	return {
		revision: e.revision,
		text: e.effectiveText ?? e.originalText ?? "",
		important: e.important,
		source: null
	};
}
function Up(e) {
	return {
		world: e.world,
		project: { ...e.project }
	};
}
function Wp(e) {
	return {
		scope: Up(e.scope),
		binding: { ...e.binding },
		key: { ...e.key },
		...e.installationId === void 0 ? {} : { installationId: e.installationId }
	};
}
function Gp(e) {
	return {
		requestId: e.requestId,
		...Wp(e)
	};
}
function Kp(e) {
	return {
		...e,
		source: e.source === null ? null : { ...e.source }
	};
}
function qp(e) {
	return {
		text: e.text,
		source: e.source === null ? null : { ...e.source }
	};
}
function Jp(e) {
	return e.type === "close" ? { type: "close" } : e.type === "open-lesson" ? {
		type: "open-lesson",
		scope: Up(e.scope),
		binding: { ...e.binding },
		key: { ...e.key }
	} : {
		type: "open-capture",
		scope: Up(e.scope),
		binding: { ...e.binding },
		recordId: e.recordId,
		source: { ...e.source }
	};
}
function Yp(e) {
	return e.kind === "capture" ? {
		...e,
		source: { ...e.source }
	} : { ...e };
}
function Xp(e) {
	return {
		requestId: e.requestId,
		binding: { ...e.binding },
		scope: Up(e.scope),
		key: { ...e.key },
		expectedRevision: e.expectedRevision,
		change: Yp(e.change)
	};
}
//#endregion
//#region src/lib/curated-session.ts
function Zp(e, t) {
	return e.world === t.world && e.kind === t.kind && e.id === t.id;
}
function Qp(e, t) {
	return e.kind === t.kind && (e.kind !== "project" || e.id === t.id);
}
var $p = (e) => e.binding.kind === "installation" ? e.binding.id : e.installationId ?? null, em = class {
	world;
	#e;
	#t;
	#n = !0;
	#r;
	#i = new hf();
	#a = /* @__PURE__ */ new Set();
	#o = 0;
	#s = 0;
	#c = null;
	#l = 0;
	#u = 0;
	#d = 0;
	#f = 0;
	#p = 0;
	#m = null;
	#h = 0;
	#g = null;
	#_ = null;
	#v = null;
	#y = null;
	#b = [];
	view;
	constructor(e) {
		this.#e = e, this.world = e.world, this.#t = e.uuid(), this.#r = `web-${e.uuid()}`, this.view = {
			editor: this.#i.state,
			dirty: !1,
			sending: !1,
			canRetry: !1,
			storageWorks: !0,
			store: null,
			locationId: null,
			handshakeError: null,
			block: null,
			choices: [],
			project: null,
			filter: "saved",
			search: "",
			items: [],
			total: 0,
			nextCursor: null,
			listLoading: !1,
			listError: null,
			listReadAt: null,
			listStale: !1,
			extras: null,
			detailError: null,
			detailReadAt: null,
			detailStale: !1,
			confirmed: null,
			captureExists: !1,
			purgeCheck: null,
			leavePrompt: null,
			foreignWorld: null,
			routeError: null
		};
	}
	subscribe(e) {
		return this.#a.add(e), () => this.#a.delete(e);
	}
	#x(e) {
		if (this.#n) {
			this.view = {
				...this.view,
				...e
			};
			for (let e of this.#a) e();
		}
	}
	#S(e, t) {
		this.#n && this.#e.toast(e, t);
	}
	#C(e) {
		this.#n && this.#e.replaceHash(e);
	}
	get installationId() {
		return this.view.block === null ? this.#_ : null;
	}
	get binding() {
		return this.view.block === null ? this.#_ === null ? this.view.store?.state === "uninitialized" && this.view.locationId !== null ? {
			kind: "location",
			id: this.view.locationId
		} : null : {
			kind: "installation",
			id: this.#_
		} : null;
	}
	#w() {
		return {
			fetch: this.#e.fetch,
			headers: this.#e.headers(),
			base: this.#e.base
		};
	}
	#T() {
		if (!this.#n) return;
		let e = this.#i, t = e.state, n = e.sending, r = !1;
		if (t.pending !== null && !n) try {
			e.prepare(t.pending.requestId), r = !0;
		} catch {
			r = !1;
		}
		let i = fs(this.#e.storage, this.world, this.#t, e.snapshot());
		this.#x({
			editor: t,
			dirty: e.dirty,
			sending: n,
			canRetry: r,
			storageWorks: i !== "failed"
		});
	}
	async #E(e, t, n, r) {
		let i = this.#r, a = this.#i, o = this.#p, s = () => this.#n && i === this.#r && a === this.#i && o === this.#p && r();
		try {
			let r = await os(e, t, n, this.#w());
			if (!s()) return {
				ok: !1,
				stale: !0
			};
			let i = t.binding;
			if (i !== void 0) {
				let t = r?.store;
				if (t === void 0) throw new vo("MALFORMED", null);
				let n = i.slice(i.indexOf(":") + 1);
				if (!(i.startsWith("installation:") ? t.installationId === n : i.startsWith("location:") && t.locationId === n)) throw new vo("INSTALLATION_MISMATCH", null);
				if (i.startsWith("location:") && e !== "lessons.projects" && e !== "lessons.receipt" && this.#_ === null && t.installationId !== null) throw new vo("STORE_CHANGED", null);
			}
			return {
				ok: !0,
				value: r
			};
		} catch (e) {
			if (!s()) return {
				ok: !1,
				stale: !0
			};
			let t = e instanceof vo ? e : new vo("TRANSPORT", null);
			return t.code === "INSTALLATION_MISMATCH" && this.#O(), {
				ok: !1,
				stale: !1,
				error: t
			};
		}
	}
	#D(e) {
		let t = $p(e) ?? this.#i.state.expectedInstallation;
		return t === null ? e.binding : {
			kind: "installation",
			id: t
		};
	}
	#O() {
		this.#k(), this.#x({ store: null }), this.#j({
			reason: "mismatch",
			expected: this.#_ ?? this.#i.state.expectedInstallation ?? this.#v,
			current: null
		});
	}
	#k() {
		this.#p++, this.#r = `web-${this.#e.uuid()}`, this.#i.connect(this.#r), this.#T();
	}
	#A(e) {
		let t = this.#i.state, n = t.target === null ? this.#v : t.expectedInstallation;
		if (n !== null && e !== n) return {
			reason: "mismatch",
			expected: n,
			current: e
		};
		let r = t.pending;
		return n === null && r !== null && $p(r) === null && e !== null ? {
			reason: "unknown-origin",
			expected: null,
			current: e
		} : n === null && this.#_ !== null && e !== this.#_ ? {
			reason: "mismatch",
			expected: this.#_,
			current: e
		} : null;
	}
	#j(e) {
		if (e === null) {
			this.#x({
				block: null,
				choices: this.#b
			});
			return;
		}
		this.#x({
			block: e,
			choices: [],
			items: [],
			total: 0,
			nextCursor: null,
			extras: null,
			listReadAt: null,
			listStale: !1,
			detailReadAt: null,
			detailStale: !1
		});
	}
	async handshake() {
		let e = ++this.#f, t = this.#p, n = () => e === this.#f && t === this.#p, r = this.#m;
		this.#m = null, this.#x({ handshakeError: null });
		let i = await this.#E("lessons.store", {}, Lo, n);
		if (!i.ok) return i.stale || this.#x({ handshakeError: tm(i.error) }), !1;
		let a = i.value;
		if (a.state === "error") return this.#x({ handshakeError: `Curation storage is unavailable (${a.code}).` }), !1;
		let o = a.state === "ready" ? `installation:${a.installationId}` : `location:${a.locationId}`, s = await this.#E("lessons.projects", {
			world: this.world,
			binding: o
		}, (e) => Ro(e, Uo), n);
		if (!s.ok) return s.stale || this.#x({ handshakeError: tm(s.error) }), !1;
		let c = s.value;
		{
			if (a.state === "ready" && c.store.installationId !== a.installationId) return this.#x({ handshakeError: "The store changed while loading. Refresh to try again." }), !1;
			if (!c.value.every((e) => e.scope.world === this.world)) return this.#x({ handshakeError: "The store sent projects for another world." }), !1;
			let e = c.store.installationId, t = this.#_, n = this.view.store, i = this.view.locationId, o = this.view.block, s = this.#i.state.gate, l = this.#i.state.generation, u = this.#i.state.target === null ? this.#v : this.#i.state.expectedInstallation;
			r !== null && this.#i.state.target === null && e === r && (this.#_ = r);
			let d = this.#A(e);
			d === null && (this.#_ === null ? this.#_ = u ?? e : u !== null && u !== this.#_ && e === u && (this.#_ = u)), this.#b = c.value, this.#x({
				store: e === null ? {
					state: "uninitialized",
					locationId: c.store.locationId
				} : {
					state: "ready",
					installationId: e
				},
				locationId: c.store.locationId
			});
			let f = this.#p;
			d !== null && this.#k(), this.#i.observe({
				connectionEpoch: this.#r,
				binding: {
					kind: "location",
					id: c.store.locationId
				},
				installationId: e,
				pinnedLocationRetry: !0
			}), this.#j(d);
			let p = e === null ? n?.state !== "uninitialized" || n.locationId !== c.store.locationId : n?.state !== "ready" || n.installationId !== e, m = o?.reason !== d?.reason || o?.expected !== d?.expected || o?.current !== d?.current, h = s !== this.#i.state.gate || l !== this.#i.state.generation;
			if ((p || i !== c.store.locationId || t !== this.#_ || m || h) && this.#p === f && this.#p++, this.#T(), d === null) {
				let e = this.#y;
				this.#v = null, this.#y = null, e !== null && this.view.project === null && this.view.choices.some((t) => Qp(t.scope.project, e)) && this.chooseProject(e);
			}
			return !0;
		}
	}
	browseCurrentInstead() {
		let e = this.view.block?.current ?? null;
		e !== null && this.requestEditorChange(() => {
			if (!this.#P()) {
				this.#x({ routeError: "The earlier lesson could not be set aside: this tab holds too many unchecked saves. Nothing was changed." });
				return;
			}
			this.#h++, this.#p++, this.#v = null, this.#y = null, this.#C("#/artifacts"), this.#x({
				project: null,
				items: [],
				total: 0,
				nextCursor: null,
				listReadAt: null,
				listStale: !1,
				routeError: null
			}), this.#m = e, this.handshake().then((t) => {
				if (!t || this.view.block !== null || this.#_ !== e) return;
				let n = _s(this.#e.storage, this.world, e);
				n !== null && this.view.choices.some((e) => Qp(e.scope.project, n)) && this.chooseProject(n);
			});
		});
	}
	chooseProject(e) {
		let t = this.#i.state.target;
		if (t !== null && (e === null || !Qp(t.scope.project, e)) && !this.#P()) return this.#F();
		this.#h++, this.#p++, this.#x({
			project: e,
			items: [],
			total: 0,
			nextCursor: null,
			listReadAt: null,
			listStale: !1,
			listError: null
		});
		let n = this.installationId;
		e !== null && n !== null && this.#n && this.#x({ storageWorks: gs(this.#e.storage, this.world, n, e) && this.view.storageWorks }), this.reloadList();
	}
	selectProject(e) {
		let t = e === "" ? null : go(e), n = this.view.project;
		t !== null && n !== null && Qp(t, n) || (t !== null || n !== null) && this.requestEditorChange(() => {
			if (!this.#P()) return this.#F();
			is(this.#e.hash()).kind !== "none" && this.#C("#/artifacts"), this.chooseProject(t);
		});
	}
	async reloadList(e = !1) {
		let t = this.view.project, n = this.binding;
		if (t === null || n === null) return;
		let r = ++this.#o;
		this.#x({ listLoading: !0 });
		let i = this.view.filter, a = _o({
			world: this.world,
			project: t,
			binding: n,
			collection: i === "important" ? "all" : i,
			...i === "important" ? { important: !0 } : {},
			search: this.view.search.trim(),
			...e && this.view.nextCursor !== null ? { cursor: this.view.nextCursor } : {}
		}), o = await this.#E("lessons.browse", a, (e) => Ro(e, Bo), () => r === this.#o);
		if (r === this.#o && this.#x({ listLoading: !1 }), !o.ok) {
			o.stale || this.#x({
				listError: tm(o.error),
				listStale: this.view.block === null && this.view.listReadAt !== null
			});
			return;
		}
		let s = o.value;
		if (this.view.block === null && s.store.installationId === this.#_) {
			if (!s.value.items.every((e) => e.key.world === this.world && e.scope.world === this.world && Qp(e.scope.project, t))) {
				this.#x({
					listError: "The store sent lessons for another project.",
					listStale: this.view.listReadAt !== null
				});
				return;
			}
			this.#x({
				items: e ? [...this.view.items, ...s.value.items] : s.value.items,
				total: s.value.total,
				nextCursor: s.value.nextCursor,
				listError: null,
				listReadAt: this.#e.now(),
				listStale: !1
			});
		}
	}
	setFilter(e) {
		this.#x({
			filter: e,
			nextCursor: null
		}), this.reloadList();
	}
	setSearch(e) {
		e !== this.view.search && (this.#o++, this.#x({
			search: e,
			listLoading: !1
		}));
	}
	scopeLabel(e) {
		return this.view.choices.find((t) => t.scope.world === e.world && Qp(t.scope.project, e.project))?.label ?? ho(e.project);
	}
	loadDetail() {
		let e = this.#s, t = this.#M();
		return this.#s !== e && (this.#c = {
			seq: this.#s,
			done: t
		}), t;
	}
	async #M() {
		if (this.view.block !== null) return null;
		let e = this.#i, t = e.state, n = t.target;
		if (n === null || t.phase === "purged") return null;
		let r = t.generation, i = this.#r, a = ++this.#s;
		this.#l++;
		let o = {
			key: Ja(n.key),
			project: ho(n.scope.project),
			binding: mo(this.#D(n))
		}, s = await this.#E("lessons.get", o, (e) => Ro(e, (e) => e === null ? null : Io(e)), () => a === this.#s);
		if (!s.ok) return !s.stale && e.state.generation === r && this.#x({
			detailError: tm(s.error),
			detailStale: this.view.detailReadAt !== null
		}), null;
		let c = s.value, l = {
			operation: "read",
			connectionEpoch: i,
			generation: r,
			target: n,
			installationId: c.store.installationId
		};
		if (c.value === null) return e.dispatch({
			type: "detail-missing",
			generation: r,
			target: n
		}, l), this.#T(), null;
		if (e.dispatch({
			type: "loaded",
			generation: r,
			target: n,
			view: c.value.lesson
		}, l), this.#T(), e.state.generation !== r || e.state.loaded === null || JSON.stringify(e.state.loaded) !== JSON.stringify(c.value.lesson)) return null;
		let u = this.view.extras, d = u !== null && Zp(u.key, c.value.lesson.key) && u.revision === c.value.lesson.revision && u.history !== null && !u.historyError;
		return this.#x({
			detailError: null,
			detailReadAt: this.#e.now(),
			detailStale: !1,
			extras: {
				readSeq: a,
				generation: r,
				revision: c.value.lesson.revision,
				key: c.value.lesson.key,
				provenance: c.value.provenance,
				diagnostics: c.value.diagnostics,
				history: d ? u.history : null,
				historyCursor: d ? u.historyCursor : null,
				historyTotal: d ? u.historyTotal : null,
				historyError: !1
			}
		}), d || this.#N(a, n.key, o, null), e.state.loaded;
	}
	async #N(e, t, n, r) {
		let i = ++this.#l, a = () => {
			let n = this.view.extras;
			return i === this.#l && n !== null && n.readSeq === e && Zp(n.key, t) && (r === null || n.historyCursor === r);
		}, o = await this.#E("lessons.history", {
			...n,
			limit: "20",
			...r === null ? {} : { cursor: r }
		}, (e) => Ro(e, Ho), a), s = this.view.extras;
		if (s === null || !a()) return;
		if (!o.ok) {
			o.stale || this.#x({ extras: {
				...s,
				historyError: !0
			} });
			return;
		}
		let c = o.value.value, l = r === null ? c.items : [...s.history ?? [], ...c.items];
		this.#x({ extras: {
			...s,
			history: l,
			historyCursor: c.nextCursor,
			historyTotal: c.total,
			historyError: !1
		} });
	}
	async loadMoreHistory() {
		let e = this.view.extras, t = this.#i.state.target;
		if (e === null || e.historyCursor === null || t === null || !Zp(t.key, e.key)) return;
		let n = {
			key: Ja(t.key),
			project: ho(t.scope.project),
			binding: mo(this.#D(t))
		};
		await this.#N(e.readSeq, e.key, n, e.historyCursor);
	}
	needsPrompt() {
		return this.#i.dirty || this.view.editor.gate === "mismatch" && this.view.editor.pending !== null;
	}
	requestEditorChange(e) {
		if (!this.needsPrompt()) {
			e();
			return;
		}
		this.#g = e, this.#x({ leavePrompt: { quarantined: this.view.editor.gate === "mismatch" } });
	}
	guardLeave(e) {
		return this.needsPrompt() ? (this.#g = e, this.#x({ leavePrompt: { quarantined: this.view.editor.gate === "mismatch" } }), !1) : this.#P() ? !0 : (this.#F(), !1);
	}
	stay() {
		this.#g = null, this.#x({ leavePrompt: null }), this.#i.dispatch({ type: "stay" }), this.#T();
	}
	discardAndGo() {
		let e = this.view.leavePrompt, t = this.#g;
		if (this.#g = null, this.#x({ leavePrompt: null }), e === null || t === null) return;
		if (!this.#P(!0)) return this.#F();
		let n = this.#f;
		t(), e.quarantined && n === this.#f && this.handshake();
	}
	#P(e = !1) {
		let t = this.#i.state;
		if (t.target === null) return !0;
		let n = this.view.store === null && this.#f > 0, r = t.expectedInstallation ?? $p(t.target), i = t.phase === "purged";
		if (t.gate === "mismatch") {
			if (!e && this.#i.dirty) return !1;
			let t = new hf(), n = `web-${this.#e.uuid()}`;
			if (t.connect(n), t.dispatch({
				type: "hydrate",
				snapshot: this.#i.snapshot()
			}), t.state.error?.fields.includes("snapshot") || (t.dispatch({ type: "close" }), t.state.target !== null)) return !1;
			this.#i = t, this.#r = n;
		} else this.#i.dispatch({ type: "close" }), e && this.#i.state.target !== null && this.#i.dispatch({ type: "discard" });
		let a = this.#i.state.target === null;
		return a && (this.#p++, this.#I(), n && (this.#v = r, this.view.project === null && t.target.scope.world === this.world && (this.#y = { ...t.target.scope.project }))), this.#T(), a && n && this.handshake(), a && i && this.view.project !== null && this.view.block === null && this.reloadList(), a;
	}
	#F() {
		let e = this.#i.state.target, t = e === null ? null : $p(e) ?? this.#i.state.expectedInstallation;
		e !== null && t !== null && this.#C(rs(t, e.key)), this.#x({ routeError: "The open lesson could not be set aside: this tab holds too many unchecked saves. Reload the page to continue." });
	}
	#I() {
		this.#x({
			extras: null,
			confirmed: null,
			captureExists: !1,
			purgeCheck: null,
			detailError: null,
			detailReadAt: null,
			detailStale: !1
		});
	}
	openLesson(e) {
		this.requestEditorChange(() => this.#L(e.key, e.scope));
	}
	#L(e, t) {
		let n = this.binding;
		if (n === null) return;
		this.#h++, this.#i.dispatch({
			type: "open-lesson",
			scope: t,
			binding: n,
			key: e
		});
		let r = this.#i.state.target;
		if (r === null || !Zp(r.key, e)) return this.#T(), this.#F();
		this.#p++, this.#I(), this.#T();
		let i = this.installationId;
		i !== null && this.#C(rs(i, e)), this.loadDetail();
	}
	startCapture() {
		this.requestEditorChange(() => {
			let e = this.binding, t = this.view.project;
			if (e !== null && t !== null) {
				if (this.#h++, this.#i.dispatch({
					type: "open-capture",
					scope: {
						world: this.world,
						project: t
					},
					binding: e,
					recordId: this.#e.uuid(),
					source: {
						kind: "explicit_quote",
						quote: null,
						reference: null,
						quoteRedacted: !1,
						captureSessionId: null,
						sourceConversationId: null,
						sourceRowId: null,
						sourceAgentId: null
					}
				}), this.#i.state.mode !== "capture") return this.#T(), this.#F();
				this.#p++, this.#I(), this.#T();
			}
		});
	}
	closeEditor() {
		this.requestEditorChange(() => {
			if (this.#h++, !this.#P()) return this.#F();
			this.#C("#/artifacts");
		});
	}
	openExisting() {
		let e = this.#i.state.target;
		if (e === null || !this.view.captureExists) return;
		let t = { ...e.key }, n = {
			world: e.scope.world,
			project: { ...e.scope.project }
		};
		this.requestEditorChange(() => this.#L(t, n));
	}
	async openRoute(e) {
		let t = ++this.#h;
		if (this.#p++, this.#x({
			routeError: null,
			foreignWorld: null
		}), this.#_ === null && this.view.store === null && this.view.block === null && (!await this.handshake() || t !== this.#h || !this.#n)) return;
		let n = (e) => {
			if (this.#i.state.target !== null && !this.#i.dirty && !this.#P()) return this.#F();
			this.#x(e);
		};
		if (e.key.world !== this.world) return n({ foreignWorld: e.key.world });
		if (this.view.block !== null) return n({ routeError: "This lesson link cannot be opened until the installation question above is settled." });
		if (this.installationId !== e.installationId) return n({ routeError: "Different SIL installation. This link was made for another installation, so nothing is looked up here." });
		let r = await this.#E("lessons.locate", {
			key: Ja(e.key),
			binding: `installation:${e.installationId}`
		}, (t) => zo(t, e.installationId, e.key), () => t === this.#h);
		if (!r.ok) {
			r.stale || n({ routeError: tm(r.error) });
			return;
		}
		let i = r.value.value;
		if (i === null) return n({ routeError: "No lesson with this ID in this installation." });
		let a = this.view.project;
		(a === null || !Qp(a, i.project)) && this.chooseProject(i.project), this.#L(e.key, i);
	}
	#R(e) {
		let t = this.view.editor.target;
		if (t === null || !Zp(t.key, e.key)) return !1;
		let n = $p(t) ?? this.view.editor.expectedInstallation;
		return n !== null && n === e.installationId && this.#_ === e.installationId && this.view.block === null;
	}
	onRouteChange(e) {
		this.#h++;
		let t = is(this.#e.hash()), n = this.view.editor.target;
		if (t.kind === "record" && this.#R(t) || t.kind === "none" && n === null) return;
		let r = () => {
			t.kind === "record" ? this.openRoute(t) : this.#P() ? t.kind === "invalid" && this.#x({
				routeError: "This lesson link is not valid.",
				foreignWorld: null
			}) : this.#F();
		};
		if (this.needsPrompt()) {
			let t = this.#e.hash();
			this.#C(e), this.requestEditorChange(() => {
				this.#C(t), r();
			});
			return;
		}
		r();
	}
	switchWorld() {
		let e = this.view.foreignWorld;
		e !== null && this.#e.requestLeave(() => this.#e.setWorld(e));
	}
	openReview(e) {
		this.#e.requestLeave(() => this.#e.openReview(e));
	}
	#z() {
		let e = this.#i.state, t = e.target;
		if (t === null || t.scope.project.kind !== "project" || e.mode !== "capture") return null;
		let n = t.scope.project, r = this.view.choices.find((e) => Qp(e.scope.project, n));
		return !r || r.root === null ? null : {
			world: this.world,
			projectId: n.id,
			root: r.root
		};
	}
	#B() {
		return $i() ? (this.#S("This console is read only inside the gateway. Open the standalone review page to make changes.", "error"), !0) : !1;
	}
	async submit(e) {
		if (this.view.block !== null || this.#B()) return;
		let t = cs(), n = this.#i.state.mode;
		if (this.#i.dispatch({
			type: "submit",
			requestId: t,
			intent: e
		}), this.#T(), this.#i.state.pending?.requestId !== t) return;
		let r = e.kind === "save" ? n === "capture" ? "capture" : "edit" : e.kind;
		await this.#V(t, e.kind === "important" ? {
			kind: r,
			value: e.value
		} : { kind: r });
	}
	async #V(e, t) {
		if (this.#B()) return;
		let n = this.#i, r;
		try {
			r = n.beginAttempt(e);
		} catch {
			this.#T();
			return;
		}
		this.#x({
			confirmed: null,
			captureExists: !1,
			purgeCheck: null
		}), this.#T();
		let i = await ss(r.prepared, this.#z(), {
			fetch: this.#e.fetch,
			headers: this.#e.headers(),
			timeoutMs: this.#e.timeoutMs
		});
		n.finishAttempt(r.token, i.completion), this.#n && n === this.#i && (this.#T(), await this.#H(i, t));
	}
	async #H(e, t) {
		let n = this.#i.state;
		if (n.phase === "purged") {
			await this.#U(t?.kind === "purge");
			return;
		}
		if (n.phase === "conflict") {
			if (n.mode === "capture" && n.error?.code === "CAPTURE_EXISTS") {
				this.#x({ captureExists: !0 });
				return;
			}
			await this.loadDetail();
			return;
		}
		if (e.completion.kind !== "success" || n.pending !== null || e.completion.receipt.state !== "completed") return;
		let r = e.completion.receipt.result;
		this.view.store?.state !== "ready" && await this.handshake(), await this.#G(r.key, r.revision, t);
	}
	async #U(e) {
		let t = this.#i, n = t.state, r = n.target;
		if (r === null) return;
		let i = this.#h, a = ++this.#d;
		this.#x({
			extras: null,
			purgeCheck: "pending"
		});
		let o = {
			key: Ja(r.key),
			project: ho(r.scope.project),
			binding: mo(this.#D(r))
		}, s = await this.#E("lessons.get", o, (e) => Ro(e, (e) => e === null ? null : Io(e)), () => i === this.#h && a === this.#d);
		if (!s.ok && s.stale) {
			let e = this.#i.state;
			this.#n && t === this.#i && i === this.#h && a === this.#d && this.view.purgeCheck === "pending" && e.phase === "purged" && e.target !== null && Zp(e.target.key, r.key) && Qp(e.target.scope.project, r.scope.project) && e.expectedInstallation === n.expectedInstallation && this.#x({ purgeCheck: "unavailable" });
			return;
		}
		let c = n.expectedInstallation, l = s.ok ? s.value : null, u = l !== null && l.value !== null && l.value.lesson.sourceStatus === "purged" && Zp(l.value.lesson.key, r.key) && (c === null || l.store.installationId === c);
		if (this.#x({ purgeCheck: u ? "verified" : "unavailable" }), u) {
			let e = this.view.items.filter((e) => !Zp(e.key, r.key));
			e.length !== this.view.items.length && this.#x({
				items: e,
				total: Math.max(0, this.view.total - (this.view.items.length - e.length)),
				nextCursor: null,
				listReadAt: null,
				listStale: !1
			});
		}
		u && e && this.#S("Purged locally. Its curated wording, quotes and history are gone from this installation.", "ok"), this.reloadList();
	}
	async #W() {
		let e = this.#i, { target: t, generation: n } = e.state, r = this.#r, i = this.#p, a = this.#_, o = () => {
			let o = e.state;
			return this.#n && e === this.#i && r === this.#r && i === this.#p && a === this.#_ && this.view.block === null && o.generation === n && t !== null && o.target !== null && Zp(o.target.key, t.key) && Qp(o.target.scope.project, t.scope.project);
		}, s = this.#s, c = this.loadDetail(), l = this.#s;
		if (l === s) return c;
		for (;;) {
			let e = await c;
			if (e !== null) return o() ? e : null;
			let t = this.#c;
			if (t === null || t.seq <= l || !o()) return null;
			l = t.seq, c = t.done;
		}
	}
	async #G(e, t, n) {
		let r = await this.#W();
		if (r === null || !Go(t, e, r)) {
			this.#x({ confirmed: null });
			return;
		}
		let i = n?.kind === "capture" ? "Saved locally. Not installed or queued for learning." : n?.kind === "important" ? n.value ? "Marked important." : "No longer marked important." : n?.kind === "acknowledge-source" ? "Current source accepted." : "Saved.";
		this.#x({ confirmed: i }), this.#S(i, "ok");
		let a = this.installationId;
		a !== null && this.#C(rs(a, e)), this.reloadList();
	}
	async checkOutcome() {
		let e = this.#i, t = e.state.pending;
		if (t === null) return;
		let n = {
			scope: t.scope,
			binding: t.binding,
			key: t.key
		}, r = this.#r, i = ++this.#u, a = $p(t), o = a === null ? t.binding : {
			kind: "installation",
			id: a
		}, s = await this.#E("lessons.receipt", {
			key: Ja(t.key),
			project: ho(t.scope.project),
			binding: mo(o),
			requestId: t.requestId
		}, (e) => Ro(e, (e) => Wo(e, t.requestId)), () => i === this.#u && e.state.pending?.requestId === t.requestId);
		if (!s.ok) {
			s.stale || this.#S(`Could not check the earlier save: ${tm(s.error)} Its outcome is still unknown.`, "error");
			return;
		}
		let c = s.value;
		if (e.dispatch({
			type: "receipt",
			generation: t.generation,
			requestId: t.requestId,
			target: n,
			receipt: c.value
		}, {
			operation: "receipt",
			connectionEpoch: r,
			generation: t.generation,
			target: n,
			requestId: t.requestId,
			installationId: c.store.installationId
		}), this.#T(), c.value.state === "unknown") {
			this.#S("No result recorded for this request yet. It may still be running.", "info");
			return;
		}
		(e.state.pending === null || this.view.block !== null) && await this.handshake(), c.value.state === "committed" && e.state.pending === null && await this.#G(c.value.key, c.value.revision, null), c.value.state === "purged" && await this.#U(!1);
	}
	async retry() {
		let e = this.#i.state.pending;
		e !== null && await this.#V(e.requestId, null);
	}
	editText(e) {
		this.#i.dispatch({
			type: "edit-text",
			text: e
		}), this.#T();
	}
	editSource(e) {
		let t = this.view.editor.draft?.source;
		t && (this.#i.dispatch({
			type: "edit-source",
			source: {
				...t,
				...e
			}
		}), this.#T());
	}
	cancelEdit() {
		let e = this.view.editor;
		if (e.mode === "capture" && e.pending === null) {
			this.requestEditorChange(() => {
				this.#P() || this.#F();
			});
			return;
		}
		this.#i.dispatch({ type: "discard" }), this.#T();
	}
	rebase() {
		this.#i.dispatch({ type: "rebase" }), this.#T();
	}
	async refresh() {
		if (this.view.sending || this.view.leavePrompt !== null || !await this.handshake()) return;
		await this.reloadList();
		let e = this.#i.state;
		e.target !== null && e.phase === "purged" && this.view.block === null && this.view.purgeCheck === "unavailable" ? await this.#U(!1) : e.target !== null && e.phase !== "purged" && (e.mode === "existing" || e.pending !== null) && await this.loadDetail();
	}
	get dirty() {
		return this.#i.dirty;
	}
	async mount() {
		this.#i.connect(this.#r);
		let e = ms(this.#e.storage, this.world);
		if (e !== null && (this.#i.dispatch({
			type: "hydrate",
			snapshot: e
		}), this.#i.state.error?.fields.includes("snapshot") && hs(this.#e.storage, this.world)), ps(this.#e.storage, this.world, this.#t, this.#i.snapshot()), this.#T(), !await this.handshake()) return;
		let t = this.#i.state.target, n = is(this.#e.hash());
		if (n.kind === "record" && !(t !== null && Zp(t.key, n.key) && $p(t) === n.installationId)) {
			await this.openRoute(n);
			return;
		}
		if (n.kind === "invalid") {
			if (!this.#P()) return this.#F();
			this.#x({ routeError: "This lesson link is not valid." });
			return;
		}
		if (t !== null && t.scope.world === this.world) {
			this.chooseProject(t.scope.project), (this.#i.state.mode === "existing" || this.#i.state.pending !== null) && await this.loadDetail();
			return;
		}
		let r = this.installationId;
		if (r !== null) {
			let e = _s(this.#e.storage, this.world, r);
			e !== null && this.view.choices.some((t) => Qp(t.scope.project, e)) && this.chooseProject(e);
		}
	}
	dispose() {
		fs(this.#e.storage, this.world, this.#t, this.#i.snapshot()), this.#n = !1, this.#p++, this.#a.clear();
	}
};
function tm(e) {
	if (!(e instanceof vo)) return "Something went wrong reading lessons.";
	switch (e.code) {
		case "TRANSPORT": return "The web server did not answer.";
		case "MALFORMED": return "The server sent a response this page cannot read.";
		case "INSTALLATION_MISMATCH": return "Different SIL installation. Nothing from it is shown here.";
		case "STORE_CHANGED": return "The store changed while loading. Refresh to check its identity.";
		case "STORAGE_BUSY": return "Curation storage is busy. Try again.";
		case "STORAGE_UNAVAILABLE": return "Curation storage is unavailable.";
		case "UNSUPPORTED_SCHEMA": return "This installation's curation store has an unsupported version.";
		case "SCOPE_CONFLICT": return "This lesson belongs to another project.";
		default: return `Could not read lessons (${e.code}).`;
	}
}
function nm(e, t = []) {
	switch (e) {
		case "INSTALLATION_MISMATCH": return "Different SIL installation. Nothing from it is shown or saved here.";
		case "STORE_UNRESOLVED": return "Cannot confirm which store holds this lesson, so nothing is shown.";
		case "CURATION_CONFLICT": return "This lesson changed elsewhere. Your wording is kept.";
		case "CAPTURE_EXISTS": return "A lesson with this ID is already stored. Your wording is kept.";
		case "SCOPE_CONFLICT": return "This lesson belongs to another project.";
		case "SOURCE_CONFLICT": return "The delivery source disagrees with itself. Nothing was changed.";
		case "SENSITIVE_CONTENT": return `This looks like a secret${t.length ? ` in ${t.join(", ")}` : ""}. Remove it and save again.`;
		case "STORAGE_BUSY": return "Storage is busy. Nothing was saved. Try again.";
		case "STORAGE_UNAVAILABLE": return "Curation storage is unavailable.";
		case "UNSUPPORTED_SCHEMA": return "This installation's curation store has an unsupported version.";
		case "PURGED": return "This lesson was purged.";
		case "EDITOR_SATURATED": return "Too many unresolved saves in this tab. Reload the page to continue.";
		case "INVALID_INPUT": return `Not saved: check ${t.length ? t.join(", ") : "the input"}.`;
		default: return `Request failed (${e}).`;
	}
}
//#endregion
//#region src/components/CuratedLessons.svelte
var rm = /* @__PURE__ */ U("<span class=\"badge mono curated__installation svelte-bhg3vl\" title=\"SIL installation\"> </span>"), im = /* @__PURE__ */ U("<span class=\"badge\">no saved lessons yet</span>"), am = /* @__PURE__ */ U("<div class=\"notice error\" role=\"alert\"> <button class=\"small svelte-bhg3vl\">Try again</button></div>"), om = /* @__PURE__ */ U("<p class=\"muted small-note svelte-bhg3vl\">This tab cannot remember pending saves across a reload. Unsaved wording is never kept on reload.</p>"), sm = /* @__PURE__ */ U("<button class=\"small svelte-bhg3vl\"> </button>"), cm = /* @__PURE__ */ U("<div class=\"notice warn\" role=\"status\">This lesson link belongs to world <strong> </strong> <!></div>"), lm = /* @__PURE__ */ U("<div class=\"notice error\" role=\"alert\"> </div>"), um = /* @__PURE__ */ U("<button class=\"svelte-bhg3vl\">Check the earlier save</button>"), dm = /* @__PURE__ */ U("<button class=\"danger svelte-bhg3vl\"> </button>"), fm = /* @__PURE__ */ U("<p class=\"small-note svelte-bhg3vl\">Browsing the other installation keeps the earlier request IDs for later checks. Unsent wording is dropped after you confirm.</p>"), pm = /* @__PURE__ */ U("<div class=\"notice error curated__block\" role=\"alert\"><p><!></p> <div class=\"actions\"><button class=\"svelte-bhg3vl\">Check again</button> <!> <!></div> <!></div>"), mm = /* @__PURE__ */ U("<option> </option>"), hm = /* @__PURE__ */ U("<p class=\"muted small-note svelte-bhg3vl\">Archived lessons were already delivered. Archiving is not deletion or retirement.</p>"), gm = /* @__PURE__ */ U("<button class=\"primary svelte-bhg3vl\">New lesson</button>"), _m = /* @__PURE__ */ U("<span class=\"muted\" aria-live=\"polite\">Loading</span>"), vm = /* @__PURE__ */ U("<p class=\"muted\">Choose a project to see its curated lessons.</p>"), ym = /* @__PURE__ */ U("<div class=\"notice warn\" role=\"status\"> </div>"), bm = /* @__PURE__ */ U("<p class=\"muted small-note svelte-bhg3vl\" aria-live=\"polite\"> </p>"), xm = /* @__PURE__ */ U("<p class=\"muted\">No lessons here.</p>"), Sm = /* @__PURE__ */ U("<span class=\"chip warn\">important</span>"), Cm = /* @__PURE__ */ U("<li class=\"svelte-bhg3vl\"><button class=\"curated__item svelte-bhg3vl\"><span class=\"row__title svelte-bhg3vl\"><!> <span> </span> <span class=\"muted\"> </span></span> <span class=\"lesson-text lesson-text--clamped\"> </span></button></li>"), wm = /* @__PURE__ */ U("<div class=\"actions\"><button class=\"svelte-bhg3vl\">Load more</button></div>"), Tm = /* @__PURE__ */ U("<ul class=\"list curated__list svelte-bhg3vl\"></ul> <!>", 1), Em = /* @__PURE__ */ U("<!> <!> <!>", 1), Dm = /* @__PURE__ */ U("<div class=\"notice warn curated__prompt svelte-bhg3vl\" role=\"alertdialog\" aria-labelledby=\"curated-leave-text\"><p id=\"curated-leave-text\"><!></p> <div class=\"actions\"><button class=\"svelte-bhg3vl\">Stay</button> <button class=\"danger svelte-bhg3vl\"> </button></div></div>"), Om = /* @__PURE__ */ U("<p role=\"status\" aria-live=\"polite\"> </p>"), km = /* @__PURE__ */ U("<p class=\"warn-text\" role=\"status\"> </p>"), Am = /* @__PURE__ */ U("<p class=\"muted small-note svelte-bhg3vl\"> </p>"), jm = /* @__PURE__ */ U("<div class=\"actions\"><button class=\"svelte-bhg3vl\">Open the existing lesson</button></div>"), Mm = /* @__PURE__ */ U("<button class=\"svelte-bhg3vl\">Retry same request</button>"), Nm = /* @__PURE__ */ U("<div class=\"actions\"><button class=\"svelte-bhg3vl\">Check outcome</button> <!></div>"), Pm = /* @__PURE__ */ U("<p class=\"notice\">Review the exact text below. It is saved as written, stays on this machine, and is not installed or queued for learning.</p>"), Fm = /* @__PURE__ */ U("<div class=\"field\"><label for=\"curated-quote\">Quote from the session</label> <textarea id=\"curated-quote\" rows=\"3\" class=\"svelte-bhg3vl\"></textarea> <span class=\"hint\"> </span></div> <div class=\"field\"><label for=\"curated-reference\">Reference (optional)</label> <input id=\"curated-reference\" class=\"svelte-bhg3vl\"/> <span class=\"hint\">A quote or a reference is required.</span></div>", 1), Im = /* @__PURE__ */ U("<span class=\"curated__stored svelte-bhg3vl\">Stored wording: <span class=\"lesson-text\"> </span></span>"), Lm = /* @__PURE__ */ U("<div class=\"notice warn\" role=\"status\"> <!> <button class=\"small svelte-bhg3vl\">Edit on top of the current version</button></div>"), Rm = /* @__PURE__ */ U("<button class=\"svelte-bhg3vl\"> </button> <button class=\"danger svelte-bhg3vl\">Purge</button>", 1), zm = /* @__PURE__ */ U("<div class=\"actions\"><button class=\"primary svelte-bhg3vl\">Save</button> <button class=\"svelte-bhg3vl\">Cancel</button> <!></div>"), Bm = /* @__PURE__ */ U("<div class=\"notice error\" role=\"alertdialog\" aria-labelledby=\"curated-purge-text\"><p id=\"curated-purge-text\">Purge lesson <span class=\"mono\"> </span> </p> <div class=\"actions\"><button class=\"svelte-bhg3vl\">Keep</button> <button class=\"danger svelte-bhg3vl\">Purge permanently</button></div></div>"), Vm = /* @__PURE__ */ U("<!> <div class=\"field\"><label for=\"curated-text\">Lesson wording</label> <textarea id=\"curated-text\" rows=\"5\" class=\"svelte-bhg3vl\"></textarea></div> <!> <!> <!> <!>", 1), Hm = /* @__PURE__ */ U("<dt>Delivery text</dt> <dd class=\"lesson-text svelte-bhg3vl\"> </dd>", 1), Um = /* @__PURE__ */ U("<blockquote class=\"lesson-text svelte-bhg3vl\"> </blockquote>"), Wm = /* @__PURE__ */ U("<p class=\"mono\"> </p>"), Gm = /* @__PURE__ */ U("<p class=\"muted\"> </p> <!> <!>", 1), Km = /* @__PURE__ */ U(", repo <span class=\"mono\"> </span>", 1), qm = /* @__PURE__ */ U("Source reflection <span class=\"mono\"> </span>.", 1), Jm = /* @__PURE__ */ U("<p class=\"muted\"> <span class=\"mono\"> </span><!>.</p> <p class=\"muted\"><!></p>", 1), Ym = /* @__PURE__ */ U(", reflection <span class=\"mono\"> </span>", 1), Xm = /* @__PURE__ */ U("<p class=\"muted\"> <!>: <span class=\"lesson-text\"> </span></p>"), Zm = /* @__PURE__ */ U("<p class=\"warn-text\">The inbox and archive copies disagree. Nothing is changed until you choose.</p> <!>", 1), Qm = /* @__PURE__ */ U("<p class=\"warn-text\"> </p>"), $m = /* @__PURE__ */ U("<div class=\"actions\"><button class=\"svelte-bhg3vl\">Accept the current source</button></div>"), eh = /* @__PURE__ */ U("<div class=\"actions\"><button class=\"svelte-bhg3vl\"> </button></div>"), th = /* @__PURE__ */ U("<span class=\"muted\"> </span>"), nh = /* @__PURE__ */ U("<p class=\"warn-text\">Could not load the history.</p>"), rh = /* @__PURE__ */ U("<p class=\"muted\">Loading history.</p>"), ih = /* @__PURE__ */ U("<p class=\"muted\">No changes yet.</p>"), ah = /* @__PURE__ */ U("<span class=\"lesson-text\"> </span>"), oh = /* @__PURE__ */ U("<li class=\"svelte-bhg3vl\"><span class=\"mono\"> </span> <span class=\"muted\"> </span> <!> <!></li>"), sh = /* @__PURE__ */ U("<div class=\"actions\"><button class=\"svelte-bhg3vl\">Load older changes</button></div>"), ch = /* @__PURE__ */ U("<p class=\"warn-text\">Could not load more history.</p>"), lh = /* @__PURE__ */ U("<ol class=\"curated__history svelte-bhg3vl\"></ol> <!> <!>", 1), uh = /* @__PURE__ */ U("<dl class=\"kv curated__meta svelte-bhg3vl\"><dt>Revision</dt> <dd class=\"svelte-bhg3vl\"> </dd> <dt>Scope</dt> <dd class=\"svelte-bhg3vl\"> </dd> <!></dl> <h5 class=\"svelte-bhg3vl\">Source</h5> <!> <!> <!> <h5 class=\"svelte-bhg3vl\">History<!></h5> <!>", 1), dh = /* @__PURE__ */ U("<section class=\"curated__editor svelte-bhg3vl\" aria-labelledby=\"curated-editor-heading\"><h4 id=\"curated-editor-heading\" class=\"svelte-bhg3vl\"> <span class=\"muted mono\"> </span></h4> <!> <!> <!> <!> <!> <!> <!> <div class=\"actions\"><button class=\"svelte-bhg3vl\">Back to the list</button></div></section>"), fh = /* @__PURE__ */ U("<div class=\"panel curated svelte-bhg3vl\"><div class=\"panel__head svelte-bhg3vl\"><h3 id=\"curated-heading\">Curated lessons</h3> <!></div> <div class=\"panel__body\"><!> <!> <!> <!> <!> <div class=\"curated__controls svelte-bhg3vl\"><div class=\"field svelte-bhg3vl\"><label for=\"curated-project\">Project</label> <select id=\"curated-project\" class=\"svelte-bhg3vl\"><option>Choose a project</option><!></select></div> <div class=\"field svelte-bhg3vl\"><label for=\"curated-search\">Search curated lessons</label> <input id=\"curated-search\" type=\"search\" placeholder=\"Text in the lesson\" class=\"svelte-bhg3vl\"/></div></div> <div class=\"curated__filters svelte-bhg3vl\" role=\"group\" aria-label=\"Show\"><button class=\"svelte-bhg3vl\">Saved</button> <button class=\"svelte-bhg3vl\">Delivery inbox</button> <button class=\"svelte-bhg3vl\">Archived</button> <button class=\"svelte-bhg3vl\">Important</button></div> <!> <div class=\"actions\"><!> <button class=\"svelte-bhg3vl\">Refresh</button> <!></div> <!> <!> <!></div></div>"), ph = {
	hash: "svelte-bhg3vl",
	code: "\n  /* Shared warn and ok tints fall just under 4.5:1 in light: keep the tint, use body text. */.curated.svelte-bhg3vl .notice.warn,\n  .curated.svelte-bhg3vl .chip.ok,\n  .curated.svelte-bhg3vl .chip.warn {color:var(--fg);}.curated.svelte-bhg3vl .panel__head:where(.svelte-bhg3vl) {flex-wrap:wrap;gap:0.4rem;}.curated__installation.svelte-bhg3vl {height:auto;max-width:100%;white-space:normal;overflow-wrap:anywhere;}.curated__controls.svelte-bhg3vl {display:flex;flex-wrap:wrap;gap:0 1rem;}.curated__controls.svelte-bhg3vl .field:where(.svelte-bhg3vl) {flex:1 1 14rem;min-width:0;}.curated__filters.svelte-bhg3vl {display:flex;flex-wrap:wrap;gap:0.4rem;margin-bottom:0.5rem;}.curated__filters.svelte-bhg3vl button:where(.svelte-bhg3vl) {color:var(--fg-soft);}.curated__filters.svelte-bhg3vl button[aria-pressed=\"true\"]:where(.svelte-bhg3vl) {background:var(--accent);border-color:var(--accent);color:var(--accent-ink);}\n  /* Control edges at 3:1 or better in both themes; the shared border token is lighter. */.curated.svelte-bhg3vl textarea:where(.svelte-bhg3vl),\n  .curated.svelte-bhg3vl input:where(.svelte-bhg3vl),\n  .curated.svelte-bhg3vl select:where(.svelte-bhg3vl),\n  .curated.svelte-bhg3vl button:where(.svelte-bhg3vl):not(.primary, .danger, .curated__item) {border-color:var(--muted);}.curated.svelte-bhg3vl button.danger:where(.svelte-bhg3vl) {border-color:var(--err);}.small-note.svelte-bhg3vl {font-size:var(--fs-xs);}.curated__list.svelte-bhg3vl li:where(.svelte-bhg3vl) {padding:0;}.curated__item.svelte-bhg3vl {display:flex;flex-direction:column;align-items:stretch;gap:0.3rem;width:100%;min-height:0;padding:0.5rem 0.6rem;text-align:left;background:transparent;border-color:transparent;box-shadow:none;white-space:normal;}.curated__item[aria-current=\"true\"].svelte-bhg3vl {border-color:var(--accent);}.curated__item.svelte-bhg3vl .row__title:where(.svelte-bhg3vl) {display:flex;flex-wrap:wrap;gap:0.4rem;align-items:center;}.curated__editor.svelte-bhg3vl {margin-top:1rem;padding-top:1rem;border-top:1px solid var(--border);min-width:0;}.curated__editor.svelte-bhg3vl h4:where(.svelte-bhg3vl) {display:flex;flex-wrap:wrap;gap:0.5rem;margin:0 0 0.5rem;overflow-wrap:anywhere;}.curated__editor.svelte-bhg3vl h5:where(.svelte-bhg3vl) {margin:1rem 0 0.4rem;}.curated__editor.svelte-bhg3vl textarea:where(.svelte-bhg3vl),\n  .curated__editor.svelte-bhg3vl input:where(.svelte-bhg3vl) {width:100%;box-sizing:border-box;}.curated__status.svelte-bhg3vl {font-weight:500;}.info-text.svelte-bhg3vl {color:var(--fg-soft);}.curated__stored.svelte-bhg3vl {display:block;margin:0.4rem 0;overflow-wrap:anywhere;}.curated__prompt.svelte-bhg3vl {margin:1rem 0;}.curated__history.svelte-bhg3vl {margin:0;padding-left:1.2rem;}.curated__history.svelte-bhg3vl li:where(.svelte-bhg3vl) {margin-bottom:0.4rem;overflow-wrap:anywhere;}.curated__meta.svelte-bhg3vl dd:where(.svelte-bhg3vl),\n  blockquote.svelte-bhg3vl {overflow-wrap:anywhere;}blockquote.svelte-bhg3vl {margin:0.4rem 0;padding-left:0.8rem;border-left:3px solid var(--border-strong);}"
};
function mh(e, t) {
	We(t, !0), si(e, ph);
	let n = Q.world, r = new em({
		world: n,
		fetch: (e, t) => oa.fetch(e, t),
		headers: da,
		base: oa.base(),
		storage: () => window.sessionStorage,
		hash: () => window.location.hash,
		replaceHash: (e) => history.replaceState(null, "", e),
		toast: $,
		requestLeave: (e) => ys.request(e),
		setWorld: (e) => {
			Q.world = e;
		},
		openReview: (e) => {
			Q.openReviewPattern = e, window.location.hash = "#/review";
		},
		uuid: $o,
		timeoutMs: es,
		now: () => Date.now()
	}), i = /* @__PURE__ */ P(Xt(r.view));
	r.subscribe(() => {
		F(i, r.view, !0);
	});
	let a = /* @__PURE__ */ P(!1), o = /* @__PURE__ */ P(null), s = /* @__PURE__ */ P(null), c = /* @__PURE__ */ P(null), l = /* @__PURE__ */ M(() => V(i).editor), u = /* @__PURE__ */ M(() => V(i).store?.state === "ready" ? V(i).store.installationId : null), d = /* @__PURE__ */ M(() => V(i).project === null ? null : V(i).choices.find((e) => Qp(e.scope.project, V(i).project)) ?? null), f = /* @__PURE__ */ M(() => V(l).gate === "ready" ? V(l).loaded : null), p = /* @__PURE__ */ M(() => V(i).extras !== null && V(f) !== null && Zp(V(i).extras.key, V(f).key) && V(l).gate === "ready"), m = /* @__PURE__ */ M(() => V(l).loaded !== null && V(l).base !== null && V(l).loaded.revision > V(l).base.revision);
	yn(() => {
		V(i).leavePrompt !== null && dr().then(() => V(o)?.querySelector("button")?.focus());
	});
	async function h(e) {
		let t = document.activeElement instanceof HTMLElement ? document.activeElement : null;
		await e(), await g(t);
	}
	async function g(e) {
		if (await dr(), document.activeElement !== null && document.activeElement !== document.body) return;
		let t = (e) => e && e.isConnected && !e.disabled;
		(t(e) ? e : t(V(s)) ? V(s) : V(c)?.querySelector("button:not(:disabled)"))?.focus();
	}
	function _() {
		r.stay(), V(s)?.focus();
	}
	function v() {
		r.startCapture(), dr().then(() => V(s)?.focus());
	}
	function y() {
		r.rebase(), dr().then(() => V(s)?.focus());
	}
	function b() {
		F(a, !1), h(() => r.submit({
			kind: "purge",
			confirmed: !0
		}));
	}
	let x = null;
	function S(e) {
		r.setSearch(e.currentTarget.value), x && clearTimeout(x), x = setTimeout(() => void r.reloadList(), 250);
	}
	function C(e) {
		let t = e.currentTarget.value;
		e.currentTarget.value = V(i).project === null ? "" : ho(V(i).project), r.selectProject(t);
	}
	let w = (e) => new Date(e).toLocaleTimeString();
	function T(e, t) {
		return e === null ? t ? "Could not load yet." : "" : t ? `Showing what was loaded at ${w(e)}. The last refresh failed.` : `Loaded at ${w(e)}.`;
	}
	function E(e) {
		if (e.key !== "Escape" || e.defaultPrevented) return;
		let t = (t) => t !== null && e.target instanceof Node && t.contains(e.target);
		V(i).leavePrompt !== null && (t(V(o)) || t(V(c))) ? (e.preventDefault(), _()) : t(V(c)) && (e.preventDefault(), V(a) ? F(a, !1) : r.closeEditor());
	}
	let ee = (e) => e === "" ? null : e;
	Ui(() => {
		let e = ys.register((e) => r.guardLeave(e));
		r.mount();
		let t = (e) => r.onRouteChange(new URL(e.oldURL).hash), n = (e) => {
			r.dirty && e.preventDefault();
		}, i = () => void r.refresh(), a = setInterval(() => {
			document.visibilityState === "visible" && r.refresh();
		}, ts);
		return window.addEventListener("hashchange", t), window.addEventListener("beforeunload", n), window.addEventListener("focus", i), () => {
			clearInterval(a), x && clearTimeout(x), window.removeEventListener("hashchange", t), window.removeEventListener("beforeunload", n), window.removeEventListener("focus", i), r.dispose(), ys.unregister(e);
		};
	});
	function te() {
		let e = V(l);
		if (e.target === null) return null;
		if (e.gate === "mismatch") return {
			tone: "err",
			text: nm("INSTALLATION_MISMATCH")
		};
		switch (e.phase) {
			case "saving": return {
				tone: "info",
				text: "Saving."
			};
			case "unknown": return {
				tone: "warn",
				text: `Save outcome unknown. Request ${e.pending?.requestId ?? ""} may or may not have been saved.`
			};
			case "conflict": return {
				tone: "warn",
				text: nm(e.error?.code ?? "CURATION_CONFLICT")
			};
			case "purged": return V(i).purgeCheck === "verified" ? {
				tone: "ok",
				text: "Purged. Its curated wording, quotes and history are gone from this installation."
			} : V(i).purgeCheck === "unavailable" ? {
				tone: "warn",
				text: "Purge recorded, but the stored copy could not be checked. Its content stays hidden here."
			} : {
				tone: "info",
				text: "Purged. Checking the stored copy."
			};
			case "error": return e.error ? {
				tone: "err",
				text: nm(e.error.code, e.error.fields)
			} : null;
			case "saved": return V(i).confirmed ? {
				tone: "ok",
				text: V(i).confirmed
			} : {
				tone: "info",
				text: "Saved. Checking the stored copy."
			};
			default: return e.error ? {
				tone: "err",
				text: nm(e.error.code, e.error.fields)
			} : e.gate === "ready" ? null : {
				tone: "info",
				text: "Loading the stored copy."
			};
		}
	}
	function D(e) {
		switch (e.sourceStatus) {
			case "saved": return {
				text: "saved",
				tone: "ok"
			};
			case "queued": return {
				text: "in delivery inbox",
				tone: ""
			};
			case "archived": return {
				text: "delivered (archived)",
				tone: ""
			};
			case "changed": return {
				text: "source changed",
				tone: "warn"
			};
			case "missing": return {
				text: "source missing",
				tone: "warn"
			};
			case "conflict": return {
				text: "source conflict",
				tone: "err"
			};
			case "invalid": return {
				text: "source unreadable",
				tone: "err"
			};
			case "purged": return {
				text: "purged",
				tone: ""
			};
		}
	}
	function O(e) {
		let t = e.kind === "explicit_quote" ? "Quote pasted by you. Not checked against a transcript." : "Selected in the console. Not verified against a transcript.";
		return e.quoteRedacted ? `${t} Redacted by you.` : t;
	}
	let ne = (e) => e.effectiveText ?? e.originalText ?? "(no text)", re = /* @__PURE__ */ M(te);
	var ie = fh();
	Cr("keydown", $t, E);
	var ae = I(ie), oe = z(I(ae), 2), se = (e) => {
		var t = rm(), n = R(t);
		B(() => G(n, `installation ${V(u) ?? ""}`)), W(e, t);
	}, ce = (e) => {
		W(e, im());
	};
	K(oe, (e) => {
		V(u) ? e(se) : V(i).store?.state === "uninitialized" && e(ce, 1);
	}), j(ae);
	var le = z(ae, 2), ue = I(le), de = (e) => {
		var t = am(), n = I(t), a = z(n);
		j(t), B(() => G(n, `${V(i).handshakeError ?? ""} `)), H("click", a, () => void r.handshake()), W(e, t);
	};
	K(ue, (e) => {
		V(i).handshakeError && e(de);
	});
	var fe = z(ue, 2), pe = (e) => {
		W(e, om());
	};
	K(fe, (e) => {
		V(i).storageWorks || e(pe);
	});
	var me = z(fe, 2), he = (e) => {
		var t = cm(), a = z(I(t)), o = R(a, !0), s = z(a), c = z(s), l = (e) => {
			var t = sm(), n = R(t);
			B(() => G(n, `Switch to world ${V(i).foreignWorld ?? ""}`)), H("click", t, () => r.switchWorld()), W(e, t);
		}, u = /* @__PURE__ */ M(() => Q.worldNames.includes(V(i).foreignWorld)), d = (e) => {
			W(e, Pr("That world is not configured here."));
		};
		K(c, (e) => {
			V(u) ? e(l) : e(d, -1);
		}), j(t), B(() => {
			G(o, V(i).foreignWorld), G(s, `, not ${n ?? ""}. `);
		}), W(e, t);
	};
	K(me, (e) => {
		V(i).foreignWorld && e(he);
	});
	var ge = z(me, 2), _e = (e) => {
		var t = lm(), n = R(t, !0);
		B(() => G(n, V(i).routeError)), W(e, t);
	};
	K(ge, (e) => {
		V(i).routeError && e(_e);
	});
	var ve = z(ge, 2), ye = (e) => {
		var t = pm(), n = I(t), a = I(n), o = (e) => {
			var t = Pr();
			B(() => G(t, `An earlier save was sent before this installation existed, and it is not known whether it created it. Nothing from installation ${V(i).block.current ?? ""} is shown as that save until it is checked.`)), W(e, t);
		}, s = (e) => {
			var t = Pr();
			B(() => G(t, `Different SIL installation. The server refused a read for installation ${V(i).block.expected ?? ""}. Nothing is shown or saved until it is checked again.`)), W(e, t);
		}, c = (e) => {
			var t = Pr();
			B(() => G(t, `Different SIL installation. This pane holds work for installation ${V(i).block.expected ?? ""}, but the server now has ${V(i).block.current ?? ""}. Nothing from ${V(i).block.current ?? ""} is shown, and nothing is saved.`)), W(e, t);
		};
		K(a, (e) => {
			V(i).block.reason === "unknown-origin" ? e(o) : V(i).block.current === null ? e(s, 1) : e(c, -1);
		}), j(n);
		var u = z(n, 2), d = I(u), f = z(d, 2), p = (e) => {
			var t = um();
			H("click", t, () => void h(() => r.checkOutcome())), W(e, t);
		};
		K(f, (e) => {
			V(i).block.reason === "unknown-origin" && V(l).pending && e(p);
		});
		var m = z(f, 2), g = (e) => {
			var t = dm(), n = R(t);
			B(() => G(n, `Browse installation ${V(i).block.current ?? ""} instead`)), H("click", t, () => r.browseCurrentInstead()), W(e, t);
		};
		K(m, (e) => {
			V(i).block.current !== null && e(g);
		}), j(u);
		var _ = z(u, 2), v = (e) => {
			W(e, fm());
		};
		K(_, (e) => {
			V(i).block.current !== null && e(v);
		}), j(t), H("click", d, () => void r.refresh()), W(e, t);
	};
	K(ve, (e) => {
		V(i).block && e(ye);
	});
	var be = z(ve, 2), k = I(be), xe = z(I(k), 2), A = I(xe);
	A.value = A.__value = "", q(z(A), 17, () => V(i).choices, (e) => ho(e.scope.project), (e, t) => {
		var n = mm(), r = R(n), i = {};
		B((e) => {
			G(r, `${V(t).label ?? ""}${V(t).available ? "" : " (not on this machine)"}`), i !== (i = e) && (n.value = (n.__value = i) ?? "");
		}, [() => ho(V(t).scope.project)]), W(e, n);
	}), j(xe);
	var Se;
	Si(xe), j(k);
	var Ce = z(k, 2), Te = z(I(Ce), 2);
	Ai(Te), j(Ce), j(be);
	var Ee = z(be, 2), De = I(Ee), Oe = z(De, 2), ke = z(Oe, 2), Ae = z(ke, 2);
	j(Ee);
	var je = z(Ee, 2), Me = (e) => {
		W(e, hm());
	};
	K(je, (e) => {
		V(i).filter === "archived" && e(Me);
	});
	var Ne = z(je, 2), Pe = I(Ne), Fe = (e) => {
		var t = gm();
		B(() => t.disabled = V(i).project === null || r.binding === null || V(d) !== null && V(d).scope.project.kind === "project" && V(d).root === null), H("click", t, v), W(e, t);
	};
	K(Pe, (e) => {
		na || e(Fe);
	});
	var Ie = z(Pe, 2), Le = z(Ie, 2), Re = (e) => {
		W(e, _m());
	};
	K(Le, (e) => {
		V(i).listLoading && e(Re);
	}), j(Ne);
	var ze = z(Ne, 2), Be = (e) => {}, Ve = (e) => {
		W(e, vm());
	}, He = (e) => {
		var t = Em(), n = L(t), a = (e) => {
			var t = ym(), n = R(t);
			B(() => G(n, `Showing the last loaded list. ${V(i).listError ?? ""}`)), W(e, t);
		};
		K(n, (e) => {
			V(i).listError && e(a);
		});
		var o = z(n, 2), s = (e) => {
			var t = bm(), n = R(t, !0);
			B((e) => G(n, e), [() => T(V(i).listReadAt, V(i).listStale)]), W(e, t);
		};
		K(o, (e) => {
			(V(i).listReadAt !== null || V(i).listStale) && e(s);
		});
		var c = z(o, 2), u = (e) => {
			W(e, xm());
		}, d = (e) => {
			var t = Tm(), n = L(t);
			q(n, 21, () => V(i).items, (e) => `${e.key.kind}:${e.key.id}`, (e, t) => {
				var n = Cm(), i = I(n), a = I(i), o = I(a), s = (e) => {
					W(e, Sm());
				};
				K(o, (e) => {
					V(t).important && e(s);
				});
				var c = z(o, 2), u = R(c, !0), d = R(z(c, 2));
				j(a);
				var f = R(z(a, 2), !0);
				j(i), j(n), B((e, n, r, a) => {
					Y(i, "aria-current", e), J(c, 1, n, "svelte-bhg3vl"), G(u, r), G(d, `revision ${V(t).revision ?? ""}`), G(f, a);
				}, [
					() => V(l).target !== null && Zp(V(l).target.key, V(t).key) ? "true" : void 0,
					() => `chip ${D(V(t)).tone}`,
					() => D(V(t)).text,
					() => ne(V(t))
				]), H("click", i, () => r.openLesson(V(t))), W(e, n);
			}), j(n);
			var a = z(n, 2), o = (e) => {
				var t = wm();
				H("click", R(t), () => void r.reloadList(!0)), W(e, t);
			};
			K(a, (e) => {
				V(i).nextCursor !== null && e(o);
			}), B(() => Y(n, "aria-label", `Curated lessons, ${V(i).total ?? ""} total`)), W(e, t);
		};
		K(c, (e) => {
			V(i).items.length === 0 && !V(i).listLoading ? e(u) : e(d, -1);
		}), W(e, t);
	};
	K(ze, (e) => {
		V(i).block ? e(Be) : V(i).project === null ? e(Ve, 1) : e(He, -1);
	});
	var Ue = z(ze, 2), Ke = (e) => {
		var t = Dm(), n = I(t), a = I(n), s = (e) => {
			W(e, Pr("This lesson's store changed. Leaving keeps the pending request ID so it can be checked later, and drops the unsent wording. A request already sent is not undone."));
		}, c = (e) => {
			W(e, Pr("You have unsaved wording. A request already sent is not undone; its result will be checked by ID."));
		}, u = (e) => {
			W(e, Pr("You have unsaved wording."));
		};
		K(a, (e) => {
			V(i).leavePrompt.quarantined ? e(s) : V(i).sending || V(l).phase === "unknown" ? e(c, 1) : e(u, -1);
		}), j(n);
		var d = z(n, 2), f = I(d), p = z(f, 2), m = R(p, !0);
		j(d), j(t), Hi(t, (e) => F(o, e), () => V(o)), B(() => G(m, V(i).leavePrompt.quarantined ? "Leave" : "Discard")), H("click", f, _), H("click", p, () => r.discardAndGo()), W(e, t);
	};
	K(Ue, (e) => {
		V(i).leavePrompt && e(Ke);
	});
	var qe = z(Ue, 2), Je = (e) => {
		var t = dh(), n = I(t), o = I(n), u = R(z(o));
		j(n);
		var d = z(n, 2), g = (e) => {
			var t = Om(), n = R(t, !0);
			B(() => {
				J(t, 1, `curated__status ${V(re).tone === "err" ? "error" : V(re).tone}-text`, "svelte-bhg3vl"), G(n, V(re).text);
			}), W(e, t);
		};
		K(d, (e) => {
			V(re) && e(g);
		});
		var _ = z(d, 2), v = (e) => {
			var t = km(), n = R(t);
			B(() => G(n, `Could not refresh this lesson: ${V(i).detailError ?? ""}`)), W(e, t);
		};
		K(_, (e) => {
			V(i).detailError && e(v);
		});
		var x = z(_, 2), S = (e) => {
			var t = Am(), n = R(t, !0);
			B((e) => G(n, e), [() => T(V(i).detailReadAt, V(i).detailStale)]), W(e, t);
		};
		K(x, (e) => {
			V(l).mode === "existing" && (V(i).detailReadAt !== null || V(i).detailStale) && e(S);
		});
		var C = z(x, 2), w = (e) => {
			var t = jm();
			H("click", R(t), () => r.openExisting()), W(e, t);
		};
		K(C, (e) => {
			V(i).captureExists && e(w);
		});
		var E = z(C, 2), te = (e) => {
			var t = Nm(), n = I(t), a = z(n, 2), o = (e) => {
				var t = Mm();
				H("click", t, () => void h(() => r.retry())), W(e, t);
			};
			K(a, (e) => {
				V(i).canRetry && !na && e(o);
			}), j(t), H("click", n, () => void h(() => r.checkOutcome())), W(e, t);
		};
		K(E, (e) => {
			V(l).phase === "unknown" && V(l).pending && e(te);
		});
		var D = z(E, 2), ne = (e) => {
			var t = Vm(), n = L(t), o = (e) => {
				W(e, Pm());
			};
			K(n, (e) => {
				V(l).mode === "capture" && e(o);
			});
			var c = z(n, 2), u = z(I(c), 2);
			at(u), Hi(u, (e) => F(s, e), () => V(s)), j(c);
			var d = z(c, 2), p = (e) => {
				var t = Fm(), n = L(t), i = z(I(n), 2);
				at(i);
				var a = R(z(i, 2), !0);
				j(n);
				var o = z(n, 2), s = z(I(o), 2);
				Ai(s), we(2), j(o), B((e) => {
					ji(i, V(l).draft.source.quote ?? ""), i.disabled = V(l).pending !== null, G(a, e), ji(s, V(l).draft.source.reference ?? ""), s.disabled = V(l).pending !== null;
				}, [() => O(V(l).draft.source)]), H("input", i, (e) => r.editSource({ quote: ee(e.currentTarget.value) })), H("input", s, (e) => r.editSource({ reference: ee(e.currentTarget.value) })), W(e, t);
			};
			K(d, (e) => {
				V(l).mode === "capture" && V(l).draft.source && e(p);
			});
			var g = z(d, 2), _ = (e) => {
				var t = Lm(), n = I(t), r = z(n), i = (e) => {
					var t = Im(), n = R(z(I(t)), !0);
					j(t), B(() => G(n, V(l).loaded.effectiveText ?? V(l).loaded.originalText ?? "")), W(e, t);
				};
				K(r, (e) => {
					V(l).loaded && e(i);
				});
				var a = z(r, 2);
				j(t), B(() => {
					G(n, `A newer version (revision ${V(l).loaded?.revision ?? ""}) is stored. Your wording is kept. `), a.disabled = V(l).pending !== null;
				}), H("click", a, y), W(e, t);
			};
			K(g, (e) => {
				V(m) && e(_);
			});
			var v = z(g, 2), x = (e) => {
				var t = zm(), n = I(t), o = z(n, 2), s = z(o, 2), c = (e) => {
					var t = Rm(), n = L(t), i = R(n, !0), o = z(n, 2);
					B(() => {
						Y(n, "aria-pressed", V(f).important), n.disabled = V(l).pending !== null, G(i, V(f).important ? "Important (click to unmark)" : "Mark important"), o.disabled = V(l).pending !== null;
					}), H("click", n, () => void h(() => r.submit({
						kind: "important",
						value: !V(f).important
					}))), H("click", o, () => F(a, !0)), W(e, t);
				};
				K(s, (e) => {
					V(l).mode === "existing" && V(f) && e(c);
				}), j(t), B(() => {
					n.disabled = V(l).pending !== null || !V(i).dirty, o.disabled = V(l).pending !== null;
				}), H("click", n, () => void h(() => r.submit({ kind: "save" }))), H("click", o, () => r.cancelEdit()), W(e, t);
			};
			K(v, (e) => {
				na || e(x);
			});
			var S = z(v, 2), C = (e) => {
				var t = Bm(), n = I(t), r = z(I(n)), i = R(r), o = z(r);
				j(n);
				var s = z(n, 2), c = I(s), l = z(c, 2);
				j(s), j(t), B(() => {
					G(i, `${V(f).key.kind ?? ""}:${V(f).key.id ?? ""}`), G(o, ` in world ${V(f).key.world ?? ""}? This removes its curated wording, quote, reference and change history from this installation's curation store, and cannot be undone. Original conversations, reflections, delivery inbox files, backups and other installations are not changed.`);
				}), H("click", c, () => F(a, !1)), H("click", l, b), W(e, t);
			};
			K(S, (e) => {
				V(a) && V(f) && e(C);
			}), B(() => {
				ji(u, V(l).draft.text), u.readOnly = na, u.disabled = V(l).pending !== null;
			}), H("input", u, (e) => r.editText(e.currentTarget.value)), W(e, t);
		};
		K(D, (e) => {
			V(l).draft && V(l).phase !== "purged" && e(ne);
		});
		var ie = z(D, 2), ae = (e) => {
			var t = uh(), n = L(t), a = z(I(n), 2), o = R(a, !0), s = z(a, 4), c = R(s, !0), u = z(s, 2), d = (e) => {
				var t = Hm(), n = R(z(L(t), 2), !0);
				B(() => G(n, V(f).originalText)), W(e, t);
			};
			K(u, (e) => {
				V(f).originalText !== null && V(f).originalText !== V(f).effectiveText && e(d);
			}), j(n);
			var p = z(n, 4), m = (e) => {
				var t = Gm(), n = L(t), r = R(n, !0), a = z(n, 2), o = (e) => {
					var t = Um(), n = R(t, !0);
					B(() => G(n, V(i).extras.provenance.source.quote)), W(e, t);
				};
				K(a, (e) => {
					V(i).extras.provenance.source.quote && e(o);
				});
				var s = z(a, 2), c = (e) => {
					var t = Wm(), n = R(t, !0);
					B(() => G(n, V(i).extras.provenance.source.reference)), W(e, t);
				};
				K(s, (e) => {
					V(i).extras.provenance.source.reference && e(c);
				}), B((e) => G(r, e), [() => O(V(i).extras.provenance.source)]), W(e, t);
			}, g = (e) => {
				var t = Jm(), n = L(t), r = I(n), a = z(r), o = R(a, !0), s = z(a), c = (e) => {
					var t = Km(), n = R(z(L(t)), !0);
					B(() => G(n, V(i).extras.provenance.repo)), W(e, t);
				};
				K(s, (e) => {
					V(i).extras.provenance.repo && e(c);
				}), we(), j(n);
				var l = z(n, 2), u = I(l), d = (e) => {
					var t = qm(), n = R(z(L(t)), !0);
					we(), B(() => G(n, V(i).extras.provenance.reflectionId)), W(e, t);
				}, f = (e) => {
					W(e, Pr("No source reflection recorded."));
				};
				K(u, (e) => {
					V(i).extras.provenance.reflectionId ? e(d) : e(f, -1);
				}), j(l), B(() => {
					G(r, `From the delivery inbox (${V(i).extras.provenance.location === "active" ? "waiting" : V(i).extras.provenance.location === "archive" ? "already delivered" : "in both inbox and archive"}), pattern `), G(o, V(i).extras.provenance.pattern);
				}), W(e, t);
			}, _ = (e) => {
				var t = Zm();
				q(z(L(t), 2), 17, () => V(i).extras.provenance.copies, Yr, (e, t) => {
					var n = Xm(), r = I(n, !0), i = z(r), a = (e) => {
						var n = Ym(), r = R(z(L(n)), !0);
						B(() => G(r, V(t).reflectionId)), W(e, n);
					};
					K(i, (e) => {
						V(t).reflectionId && e(a);
					});
					var o = R(z(i, 2), !0);
					j(n), B(() => {
						G(r, V(t).location), G(o, V(t).text);
					}), W(e, n);
				}), W(e, t);
			}, v = (e) => {
				var t = Qm(), n = R(t);
				B(() => G(n, `The delivery source is ${V(i).extras.provenance.problem === "missing" ? "gone" : "unreadable"}. The saved wording is kept.`)), W(e, t);
			};
			K(p, (e) => {
				V(i).extras.provenance.kind === "capture" ? e(m) : V(i).extras.provenance.kind === "existing_lesson" && V(i).extras.provenance.state === "available" ? e(g, 1) : V(i).extras.provenance.kind === "existing_lesson" && V(i).extras.provenance.state === "conflict" ? e(_, 2) : V(i).extras.provenance.kind === "existing_lesson" && e(v, 3);
			});
			var y = z(p, 2), b = (e) => {
				var t = $m(), n = R(t);
				B(() => n.disabled = V(l).pending !== null), H("click", n, () => void h(() => r.submit({
					kind: "acknowledge-source",
					digest: V(f).sourceDigest
				}))), W(e, t);
			};
			K(y, (e) => {
				!na && V(f).sourceStatus === "changed" && V(f).sourceDigest && e(b);
			});
			var x = z(y, 2), S = (e) => {
				var t = eh(), n = I(t), i = R(n);
				j(t), B(() => G(i, `Open pattern ${V(f).relatedPattern ?? ""} in Review`)), H("click", n, () => r.openReview(V(f).relatedPattern)), W(e, t);
			};
			K(x, (e) => {
				V(f).relatedPattern && e(S);
			});
			var C = z(x, 2), w = z(I(C)), T = (e) => {
				var t = th(), n = R(t);
				B(() => G(n, `(${V(i).extras.history?.length ?? 0 ?? ""} of ${V(i).extras.historyTotal ?? ""})`)), W(e, t);
			};
			K(w, (e) => {
				V(i).extras.historyTotal !== null && e(T);
			}), j(C);
			var E = z(C, 2), ee = (e) => {
				W(e, nh());
			}, te = (e) => {
				W(e, rh());
			}, D = (e) => {
				W(e, ih());
			}, ne = (e) => {
				var t = lh(), n = L(t);
				q(n, 21, () => V(i).extras.history, (e) => e.revision, (e, t) => {
					var n = oh(), r = I(n), i = R(r), a = z(r), o = z(a), s = R(o, !0), c = z(o, 2), l = (e) => {
						var n = th(), r = R(n, !0);
						B(() => G(r, V(t).important ? "marked important" : "unmarked")), W(e, n);
					};
					K(c, (e) => {
						V(t).important !== null && e(l);
					});
					var u = z(c, 2), d = (e) => {
						var n = ah(), r = R(n, !0);
						B(() => G(r, V(t).text)), W(e, n);
					};
					K(u, (e) => {
						V(t).text !== null && e(d);
					}), j(n), B(() => {
						G(i, `r${V(t).revision ?? ""}`), G(a, ` ${V(t).kind ?? ""} `), G(s, V(t).at);
					}), W(e, n);
				}), j(n);
				var a = z(n, 2), o = (e) => {
					var t = sh();
					H("click", R(t), () => void r.loadMoreHistory()), W(e, t);
				};
				K(a, (e) => {
					V(i).extras.historyCursor !== null && e(o);
				});
				var s = z(a, 2), c = (e) => {
					W(e, ch());
				};
				K(s, (e) => {
					V(i).extras.historyError && e(c);
				}), W(e, t);
			};
			K(E, (e) => {
				V(i).extras.history === null && V(i).extras.historyError ? e(ee) : V(i).extras.history === null ? e(te, 1) : V(i).extras.history.length === 0 ? e(D, 2) : e(ne, -1);
			}), B((e) => {
				G(o, V(f).revision), G(c, e);
			}, [() => r.scopeLabel(V(f).scope)]), W(e, t);
		};
		K(ie, (e) => {
			V(f) && V(p) && V(i).extras && e(ae);
		});
		var oe = R(z(ie, 2));
		j(t), Hi(t, (e) => F(c, e), () => V(c)), B(() => {
			G(o, `${V(l).mode === "capture" ? "New lesson" : "Lesson"} `), G(u, `${V(l).target.key.kind ?? ""}:${V(l).target.key.id ?? ""}`);
		}), H("click", oe, () => r.closeEditor()), W(e, t);
	};
	K(qe, (e) => {
		V(l).target && e(Je);
	}), j(le), j(ie), B((e) => {
		xe.disabled = V(i).choices.length === 0, Se !== (Se = e) && (xe.value = (xe.__value = Se) ?? "", xi(xe, Se)), ji(Te, V(i).search), Te.disabled = V(i).project === null || V(i).block !== null, Y(De, "aria-pressed", V(i).filter === "saved"), De.disabled = V(i).project === null || V(i).block !== null, Y(Oe, "aria-pressed", V(i).filter === "inbox"), Oe.disabled = V(i).project === null || V(i).block !== null, Y(ke, "aria-pressed", V(i).filter === "archived"), ke.disabled = V(i).project === null || V(i).block !== null, Y(Ae, "aria-pressed", V(i).filter === "important"), Ae.disabled = V(i).project === null || V(i).block !== null, Ie.disabled = V(i).project === null && V(i).block === null;
	}, [() => V(i).project === null ? "" : ho(V(i).project)]), H("change", xe, C), H("input", Te, S), H("click", De, () => r.setFilter("saved")), H("click", Oe, () => r.setFilter("inbox")), H("click", ke, () => r.setFilter("archived")), H("click", Ae, () => r.setFilter("important")), H("click", Ie, () => void r.refresh()), W(e, ie), Ge();
}
wr([
	"click",
	"change",
	"input"
]);
//#endregion
//#region src/lib/artifact-actions.ts
var hh = [
	"promoted",
	"active",
	"live"
];
function gh(e) {
	return hh.includes(e.status) && e.origin !== "inline";
}
function _h(e) {
	return gh(e);
}
function vh(e) {
	return !gh(e);
}
//#endregion
//#region src/lib/lessons.ts
function yh(e, t) {
	let n = t.trim().toLowerCase();
	return n === "" ? e : e.filter((e) => e.pattern.toLowerCase().includes(n) || e.text.toLowerCase().includes(n));
}
function bh(e) {
	let t = /* @__PURE__ */ new Map();
	for (let n of e) {
		let e = t.get(n.pattern);
		e ? e.push(n) : t.set(n.pattern, [n]);
	}
	return [...t].map(([e, t]) => ({
		pattern: e,
		items: t
	})).sort((e, t) => t.items.length - e.items.length || e.pattern.localeCompare(t.pattern));
}
//#endregion
//#region src/lib/verify-guard.ts
function xh(e, t) {
	return t !== null && e === t;
}
//#endregion
//#region src/lib/artifact-columns.ts
var Sh = [
	{
		label: "Pattern",
		num: !1
	},
	{
		label: "Type",
		num: !1
	},
	{
		label: "Served by",
		num: !1
	},
	{
		label: "Status",
		num: !1
	},
	{
		label: "Reflections",
		num: !0
	},
	{
		label: "Uses, 30 days",
		num: !0
	},
	{
		label: "Helpful",
		num: !0
	},
	{
		label: "Misfired",
		num: !0
	},
	{
		label: "Human votes",
		num: !1
	},
	{
		label: "Recurred, 30 days",
		num: !0
	},
	{
		label: "Rate, baseline",
		num: !1
	},
	{
		label: "Rate, since promotion",
		num: !1
	},
	{
		label: "Rate, since revision",
		num: !1
	},
	{
		label: "Proposal",
		num: !1
	},
	{
		label: "Reason",
		num: !1
	},
	{
		label: "Actions",
		num: !1
	}
], Ch = /^(?=.{1,200}$)(?!.*\.\.)(skill|hook|rule|agent):[A-Za-z0-9][A-Za-z0-9._-]*(?::[A-Za-z0-9][A-Za-z0-9._-]*)*(?:#[1-9][0-9]{0,3})?$/;
function wh(e) {
	return Ch.test(e.ref);
}
function Th(e) {
	return [...new Set(e.map((e) => e.source))].sort();
}
function Eh(e, t, n) {
	let r = t.trim().toLowerCase();
	return e.filter((e) => n && e.source !== n ? !1 : !r || e.name.toLowerCase().includes(r) || e.ref.toLowerCase().includes(r) || e.path.toLowerCase().includes(r));
}
//#endregion
//#region src/panes/Artifacts.svelte
var Dh = (e) => {
	var t = kh();
	q(t, 21, () => Sh, (e) => e.label, (e, t) => {
		var n = Oh(), r = R(n, !0);
		B(() => {
			J(n, 1, di(V(t).num ? "num" : void 0), "svelte-13itdk2"), G(r, V(t).label);
		}), W(e, n);
	}), j(t), W(e, t);
}, Oh = /* @__PURE__ */ U("<th scope=\"col\"> </th>"), kh = /* @__PURE__ */ U("<tr></tr>"), Ah = /* @__PURE__ */ U("<td class=\"num\"> </td> <td class=\"num\"> </td> <td class=\"num\"> </td> <td> </td> <td class=\"num\"> </td> <td class=\"mono\"> </td> <td class=\"mono\"> </td> <td class=\"mono\"> </td> <td> </td> <td> </td>", 1), jh = /* @__PURE__ */ U("<td class=\"num muted\">-</td> <td class=\"num muted\">-</td> <td class=\"num muted\">-</td> <td class=\"muted\">-</td> <td class=\"num muted\">-</td> <td class=\"muted\">-</td> <td class=\"muted\">-</td> <td class=\"muted\">-</td> <td class=\"muted\">-</td> <td class=\"muted\">-</td>", 1), Mh = /* @__PURE__ */ U("<td class=\"num\"> </td> <!>", 1), Nh = /* @__PURE__ */ U("<span class=\"chip\"><strong> </strong> in the ledger</span> <span class=\"chip ok\"><strong> </strong> serving</span>", 1), Ph = /* @__PURE__ */ U("<p class=\"muted\"> </p>"), Fh = /* @__PURE__ */ U("<div class=\"empty\"><strong>No artifacts yet.</strong> Accept a proposal in Review and it appears here with its scorecard.</div>"), Ih = /* @__PURE__ */ U("<span class=\"mono\"> </span>"), Lh = /* @__PURE__ */ U("<span class=\"muted\">no file yet</span>"), Rh = /* @__PURE__ */ U("<button class=\"small\">Verify</button>"), zh = /* @__PURE__ */ U("<button class=\"small\">Refine</button>"), Bh = /* @__PURE__ */ U("<button class=\"small danger\">Retire</button>"), Vh = /* @__PURE__ */ U("<button class=\"small danger\">Delete</button>"), Hh = /* @__PURE__ */ U("<tr><td class=\"mono\"> </td><td> </td><td><!></td><td><span> </span></td><!><td><div class=\"row-actions svelte-13itdk2\"><button class=\"small\">Preview</button> <!> <!> <!> <!></div></td></tr>"), Uh = /* @__PURE__ */ U("<div class=\"table-wrap\"><table><thead><!></thead><tbody></tbody></table></div>"), Wh = /* @__PURE__ */ U("<span class=\"chip warn\">truncated: the list stopped at its cap</span>"), Gh = /* @__PURE__ */ U("<span class=\"chip\"><strong> </strong> found</span> <!>", 1), Kh = /* @__PURE__ */ U("<div class=\"notice error\"> </div>"), qh = /* @__PURE__ */ U("<div class=\"empty\"><strong>Nothing else found.</strong> No skills, agents, hooks or rules files outside the ledger.</div>"), Jh = /* @__PURE__ */ U("<option> </option>"), Yh = /* @__PURE__ */ U("<p class=\"muted\">No row matches the filter.</p>"), Xh = /* @__PURE__ */ U("<button class=\"small\">Good</button> <button class=\"small\">Bad</button>", 1), Zh = /* @__PURE__ */ U("<tr><td class=\"mono\"> </td><td> </td><td><span class=\"mono\"> </span> <span class=\"muted\"> </span></td><td><span> </span></td><!><td><div class=\"row-actions svelte-13itdk2\"><button class=\"small\">Preview</button> <!></div></td></tr>"), Qh = /* @__PURE__ */ U("<div class=\"toolbar\"><div class=\"field\"><label for=\"external-filter\">Filter</label> <input id=\"external-filter\" type=\"search\" placeholder=\"Name, ref or path\"/></div> <div class=\"field\"><label for=\"external-source\">Source</label> <select id=\"external-source\"><option>All sources</option><!></select></div></div> <!>", 1), $h = /* @__PURE__ */ U("<div class=\"empty\"><strong>Nothing waiting.</strong> A lesson is queued here when a pattern has advice for you, and it clears once your next session picks it up.</div>"), eg = /* @__PURE__ */ U("<li><div class=\"row__title\"><span class=\"mono\"> </span> <span class=\"muted\"> </span></div> <p class=\"lesson-text lesson-text--clamped\"> </p></li>"), tg = /* @__PURE__ */ U("<div class=\"actions lessons-actions\"><button> </button></div>"), ng = /* @__PURE__ */ U("<ul class=\"list\"></ul> <!>", 1), rg = /* @__PURE__ */ U("<div class=\"field lessons-search\"><label for=\"lesson-search\">Search lessons</label> <input id=\"lesson-search\" type=\"search\" placeholder=\"Pattern or lesson text\"/></div> <!>", 1), ig = /* @__PURE__ */ U("<p class=\"lesson-text\"> </p>"), ag = /* @__PURE__ */ U("<li><div class=\"row__title\"><span class=\"mono\"> </span> <span class=\"muted\"> </span></div> <!></li>"), og = /* @__PURE__ */ U("<ul class=\"list\"></ul>"), sg = /* @__PURE__ */ U("<div class=\"field lessons-search\"><label for=\"all-lesson-search\">Search lessons</label> <input id=\"all-lesson-search\" type=\"search\" placeholder=\"Pattern or lesson text\"/></div> <!>", 1), cg = /* @__PURE__ */ U("<p class=\"muted\">Loading the live artifact.</p>"), lg = /* @__PURE__ */ U("<div class=\"notice warn\">Uncommitted local changes: this is what is served right now, but it was never accepted in review.</div>"), ug = /* @__PURE__ */ U("<div class=\"preview-meta svelte-13itdk2\"><span class=\"chip\"> </span> <span class=\"badge mono\"> </span> <span> </span></div> <!> <pre class=\"file svelte-13itdk2\"> </pre>", 1), dg = /* @__PURE__ */ U("<p class=\"muted\">Loading the file.</p>"), fg = /* @__PURE__ */ U("<span class=\"chip warn\">cut at 256 KB</span>"), pg = /* @__PURE__ */ U("<div class=\"preview-meta svelte-13itdk2\"><span class=\"chip\"> </span> <span class=\"badge mono\"> </span> <!></div> <pre class=\"file svelte-13itdk2\"> </pre>", 1), mg = /* @__PURE__ */ U("<span class=\"muted\">Drafting...</span>"), hg = /* @__PURE__ */ U("<button>Cancel</button> <button class=\"primary\">Create proposal</button>", 1), gg = /* @__PURE__ */ U("<p class=\"muted\">Drafts a new staged proposal for <strong class=\"mono\"> </strong> from an optional instruction, through the\n      same pipeline a promotion uses. It never applies automatically; review it in Review afterwards.</p> <div class=\"field\"><label for=\"refine-instruction\">Instruction, optional</label> <textarea id=\"refine-instruction\" placeholder=\"Describe what should change. Leave blank to let the drafter redraft on its own judgment.\"></textarea> <span class=\"hint\"> </span></div> <!> <div class=\"toolbar\"><!></div>", 1), _g = /* @__PURE__ */ U("<p class=\"muted\">Running the offline checks and the router probe.</p>"), vg = /* @__PURE__ */ U("<li class=\"svelte-13itdk2\"><span> </span> <span> </span></li>"), yg = /* @__PURE__ */ U("<div class=\"toolbar\"><button class=\"primary\"> </button></div>"), bg = /* @__PURE__ */ U("<p>Currently <strong> </strong>; the router would pick <strong> </strong>.</p> <p class=\"muted\"> </p> <!>", 1), xg = /* @__PURE__ */ U("<ul class=\"check-list svelte-13itdk2\"><li class=\"svelte-13itdk2\"><span> </span> <span>Artifact exists</span></li> <li class=\"svelte-13itdk2\"><span> </span> <span> </span></li> <li class=\"svelte-13itdk2\"><span> </span> <span> </span></li> <!></ul> <div class=\"panel__head\"><h3>Router verdict</h3></div> <!>", 1), Sg = /* @__PURE__ */ U("<div class=\"toolbar\"><button>Refresh</button> <button>Rebuild scorecards</button></div> <div class=\"panel\"><div class=\"panel__head\"><h3>Promoted artifacts</h3> <!></div> <div class=\"panel__body\"><!></div></div> <div class=\"panel\"><div class=\"panel__head\"><h3>Already on this host</h3> <!></div> <div class=\"panel__body\"><p class=\"muted\">Skills, agents, hooks and rules files the host already loads that sil did not promote. sil does not own them, so there is no refine, retire or delete here.</p> <!></div></div> <div class=\"panel\"><div class=\"panel__head\"><h3>Lessons waiting for delivery</h3> <span class=\"chip\"><strong> </strong> queued</span></div> <div class=\"panel__body lessons-card__body\"><!></div></div> <!> <!> <!> <!> <!> <!> <div class=\"panel\"><div class=\"panel__head\"><h3>Record your own verdict</h3> <span class=\"spacer\"></span> <span class=\"muted\"> </span></div> <div class=\"panel__body\"><div class=\"field\"><label for=\"feedback-ref\">Artifact reference</label> <input id=\"feedback-ref\"/> <span class=\"hint\">for example skill:verify-callsites</span></div> <div class=\"field verdict svelte-13itdk2\"><label for=\"feedback-vote\">Verdict</label> <select id=\"feedback-vote\"><option>Good, it helped</option><option>Bad, it misfired</option></select></div> <div class=\"field\"><label for=\"feedback-note\">Note, optional</label> <input id=\"feedback-note\"/> <span class=\"hint\">What happened, in one line. Stored with the vote.</span></div> <div class=\"toolbar\"><button class=\"primary\">Record feedback</button></div></div></div>", 1), Cg = {
	hash: "svelte-13itdk2",
	code: ".verdict.svelte-13itdk2 {max-width:16rem;}.row-actions.svelte-13itdk2 {display:flex;flex-wrap:nowrap;white-space:nowrap;gap:0.4rem;}.preview-meta.svelte-13itdk2 {display:flex;align-items:center;gap:0.5rem;margin-bottom:0.75rem;}.file.svelte-13itdk2 {max-height:26rem;margin:0;overflow:auto;padding:0.75rem 0.85rem;border:1px solid var(--border);border-radius:var(--r-md);background:var(--panel);font-family:var(--font-mono);font-size:var(--fs-sm);line-height:1.55;white-space:pre-wrap;overflow-wrap:anywhere;}.check-list.svelte-13itdk2 {display:flex;flex-direction:column;gap:0.5rem;margin:0 0 1rem;padding:0;list-style:none;}.check-list.svelte-13itdk2 li:where(.svelte-13itdk2) {display:flex;align-items:baseline;gap:0.5rem;}"
};
function wg(e, t) {
	We(t, !0), si(e, Cg);
	let n = (e, t = d, n = d) => {
		var r = Mh(), i = L(r), a = R(i, !0), o = z(i, 2), s = (e) => {
			var t = Ah(), r = L(t), i = R(r, !0), a = z(r, 2), o = R(a, !0), s = z(a, 2), c = R(s, !0), l = z(s, 2), u = R(l, !0), d = z(l, 2), f = R(d, !0), p = z(d, 2), m = R(p, !0), h = z(p, 2), g = R(h, !0), y = z(h, 2), b = R(y, !0), x = z(y, 2), S = R(x, !0), C = R(z(x, 2), !0);
			B((e, t, r, a) => {
				G(i, n().uses_30d), G(o, n().helpful), G(c, n().misfired), G(u, e), G(f, n().recurrence_30d ?? 0), G(m, t), G(g, r), G(b, a), G(S, n().proposal), G(C, n().reason);
			}, [
				() => _(n()),
				() => v(n().rate_baseline),
				() => v(n().rate_since_promotion),
				() => v(n().rate_since_revision)
			]), W(e, t);
		}, c = (e) => {
			var t = jh();
			we(18), W(e, t);
		};
		K(o, (e) => {
			n() ? e(s) : e(c, -1);
		}), B(() => G(a, t())), W(e, r);
	}, r = /* @__PURE__ */ P(Xt([])), i = /* @__PURE__ */ P(Xt([])), a = /* @__PURE__ */ P(!1), o = /* @__PURE__ */ P(""), s = /* @__PURE__ */ P(""), c = /* @__PURE__ */ P("good"), l = /* @__PURE__ */ P(""), u = /* @__PURE__ */ P(!1), f = /* @__PURE__ */ M(() => V(r).filter((e) => hh.includes(e.status)).length), p = /* @__PURE__ */ M(() => yh(V(i), V(l))), m = /* @__PURE__ */ M(() => bh(V(p))), h = /* @__PURE__ */ M(() => V(m).slice(0, 8));
	function g(e) {
		return hh.includes(e) ? "chip ok" : e === "staged" ? "chip accent" : "chip";
	}
	function _(e) {
		return `${e.human_good} good, ${e.human_bad} bad`;
	}
	function v(e) {
		return e ? e.rate === null ? `n/a (${e.sessions} sessions)` : `${e.hits}/${e.sessions} (${Math.round(e.rate * 100)}%)` : "n/a (0 sessions)";
	}
	async function y() {
		try {
			F(r, await Z("router.inventory", { world: Q.world }), !0);
		} catch (e) {
			$(`Could not load the inventory: ${e.message}`);
			return;
		} finally {
			F(a, !0);
		}
		try {
			F(i, await Z("lessons.list", { world: Q.world }), !0);
		} catch (e) {
			$(`Could not load lessons: ${e.message}`);
		}
	}
	async function b() {
		try {
			$(`Scorecards rebuilt: ${(await Z("artifacts.rebuild", { world: Q.world })).path}`, "ok"), await y();
		} catch (e) {
			$(`Could not rebuild the scorecards: ${e.message}`);
		}
	}
	async function x(e) {
		if (window.confirm(`Retire ${e}? The retirement is staged for review, not applied yet.`)) try {
			await Z("router.retire", {
				world: Q.world,
				pattern: e,
				confirm: !0
			}), $(`${e}: retirement staged. Accept it in Review to remove the artifact.`, "ok"), await y();
		} catch (t) {
			$(`Could not retire ${e}: ${t.message}`);
		}
	}
	async function S(e, t) {
		let n = t ? " The file it points at stays where it is." : "";
		if (window.confirm(`Delete ${e}? It disappears from this list and any staged branch is discarded.${n}`)) try {
			let t = await Z("router.delete", {
				world: Q.world,
				pattern: e,
				confirm: !0
			});
			$(t.kept ? `${e} deleted. ${t.kept} was left in place.` : `${e} deleted.`, "ok"), await y();
		} catch (t) {
			$(`Could not delete ${e}: ${t.message}`);
		}
	}
	let C = /* @__PURE__ */ P(!1), w = /* @__PURE__ */ P(!1), T = /* @__PURE__ */ P(null), E = /* @__PURE__ */ P(null);
	async function ee(e) {
		F(C, !0), F(w, !0), F(T, null), F(E, null);
		try {
			F(T, await Z("artifacts.preview", {
				world: Q.world,
				pattern: e
			}), !0);
		} catch (e) {
			F(E, e.message, !0);
		} finally {
			F(w, !1);
		}
	}
	let te = /* @__PURE__ */ P(!1), D = /* @__PURE__ */ P(!1), O = /* @__PURE__ */ P(null), ne = /* @__PURE__ */ P(null), re = /* @__PURE__ */ P(null);
	async function ie(e) {
		F(te, !0), F(D, !0), F(O, null), F(ne, null), F(re, e, !0);
		try {
			let t = await Z("artifacts.verify", {
				world: Q.world,
				pattern: e
			});
			if (!xh(e, V(re))) return;
			F(O, t, !0), F(D, !1);
		} catch (t) {
			if (!xh(e, V(re))) return;
			F(ne, t.message, !0), F(D, !1);
		}
	}
	let ae = /* @__PURE__ */ P(!1), oe = /* @__PURE__ */ P(null), se = /* @__PURE__ */ P(""), ce = /* @__PURE__ */ P(!1), le = /* @__PURE__ */ P(null), ue = 0;
	function de(e) {
		F(oe, e, !0), F(se, ""), F(le, null), F(ae, !0), ue += 1;
	}
	function fe() {
		F(ae, !1), F(oe, null), ue += 1;
	}
	async function pe() {
		let e = V(oe);
		if (!e) return;
		let t = Q.world, n = ue;
		F(ce, !0), F(le, null);
		try {
			let r = V(se).trim(), i = await Z("artifacts.refine", {
				world: t,
				pattern: e,
				...r.length > 0 ? { instruction: r } : {}
			});
			n !== ue || Q.world !== t ? $(`${e}: proposal ${i.created ? "staged" : "already staged"} in ${t}.`, "ok") : ($(i.created ? `${e}: proposal staged. Opening it in Review.` : `${e}: a proposal was already staged. Opening it.`, "ok"), F(ae, !1), F(oe, null), Q.openReviewPattern = e, window.location.hash = "#/review");
		} catch (r) {
			let i = n !== ue || Q.world !== t, a = r.message;
			i ? $(`could not refine ${e} in ${t}: ${a}`) : F(le, a, !0);
		} finally {
			F(ce, !1);
		}
	}
	let me = /* @__PURE__ */ M(() => {
		let e = V(O)?.type_check;
		return e && "upgrade" in e && e.upgrade ? e.router_type : null;
	});
	async function he() {
		let e = V(O)?.pattern ?? null, t = V(me);
		if (e && t && window.confirm(`Re-home ${e} to ${t}? The move is staged for review, not applied yet.`)) try {
			await Z("router.rehome", {
				world: Q.world,
				pattern: e,
				artifact_type: t,
				confirm: t === "none"
			}), $(`${e}: re-home to ${t} staged. Accept it in Review to apply the move.`, "ok"), F(te, !1), await y();
		} catch (t) {
			$(`Could not re-home ${e}: ${t.message}`);
		}
	}
	async function ge() {
		try {
			await Z("feedback.add", {
				world: Q.world,
				ref: V(o).trim(),
				vote: V(c),
				note: V(s)
			}), $("Feedback recorded", "ok"), F(o, ""), F(s, ""), await y();
		} catch (e) {
			$(`Could not record feedback: ${e.message}`);
		}
	}
	let _e = /* @__PURE__ */ P(Xt([])), ve = /* @__PURE__ */ P(!1), ye = /* @__PURE__ */ P(!1), be = /* @__PURE__ */ P(null), k = /* @__PURE__ */ P(""), xe = /* @__PURE__ */ P(""), A = /* @__PURE__ */ M(() => Th(V(_e))), Se = /* @__PURE__ */ M(() => Eh(V(_e), V(k), V(xe)));
	async function Ce() {
		F(be, null);
		try {
			let e = await Z("artifacts.external", { world: Q.world });
			F(_e, e.rows, !0), F(ve, e.truncated, !0);
		} catch (e) {
			F(_e, [], !0), F(ve, !1), F(be, e.message, !0);
		} finally {
			F(ye, !0);
		}
	}
	let Te = /* @__PURE__ */ P(!1), Ee = /* @__PURE__ */ P(!1), De = /* @__PURE__ */ P(null), Oe = /* @__PURE__ */ P(null);
	async function ke(e) {
		F(Te, !0), F(Ee, !0), F(De, null), F(Oe, null);
		try {
			F(De, await Z("artifacts.externalPreview", {
				world: Q.world,
				ref: e
			}), !0);
		} catch (e) {
			F(Oe, e.message, !0);
		} finally {
			F(Ee, !1);
		}
	}
	async function Ae(e, t) {
		try {
			await Z("feedback.add", {
				world: Q.world,
				ref: e,
				vote: t,
				note: ""
			}), $(`${e}: ${t} vote recorded`, "ok");
		} catch (t) {
			$(`Could not record the vote on ${e}: ${t.message}`);
		}
	}
	function je() {
		y(), Ce();
	}
	Ui(je);
	var Me = Sg(), Ne = L(Me), Pe = I(Ne), Fe = z(Pe, 2);
	j(Ne);
	var Ie = z(Ne, 2), Le = I(Ie), Re = z(I(Le), 2), ze = (e) => {
		var t = Nh(), n = L(t), i = R(I(n), !0);
		we(), j(n);
		var a = z(n, 2), o = R(I(a), !0);
		we(), j(a), B(() => {
			G(i, V(r).length), G(o, V(f));
		}), W(e, t);
	};
	K(Re, (e) => {
		V(a) && V(r).length > 0 && e(ze);
	}), j(Le);
	var Be = z(Le, 2), Ve = I(Be), He = (e) => {
		var t = Ph(), n = R(t);
		B(() => G(n, `Loading the inventory for ${Q.world ?? ""}.`)), W(e, t);
	}, Ue = (e) => {
		W(e, Fh());
	}, Ke = (e) => {
		var t = Uh(), i = I(t), a = I(i);
		Dh(I(a)), j(a);
		var o = z(a);
		q(o, 21, () => V(r), (e) => e.pattern, (e, t) => {
			var r = Hh(), i = I(r), a = R(i, !0), o = z(i), s = R(o, !0), c = z(o), l = I(c), u = (e) => {
				var n = Ih(), r = R(n, !0);
				B(() => G(r, V(t).served_by)), W(e, n);
			}, d = (e) => {
				W(e, Lh());
			};
			K(l, (e) => {
				V(t).served_by ? e(u) : e(d, -1);
			}), j(c);
			var f = z(c), p = I(f), m = R(p, !0);
			j(f);
			var h = z(f);
			n(h, () => V(t).reflections, () => V(t).scorecard);
			var _ = z(h), v = I(_), y = I(v), b = z(y, 2), C = (e) => {
				var n = Rh();
				H("click", n, () => ie(V(t).pattern)), W(e, n);
			}, w = /* @__PURE__ */ M(() => hh.includes(V(t).status));
			K(b, (e) => {
				V(w) && e(C);
			});
			var T = z(b, 2), E = (e) => {
				var n = zh();
				H("click", n, () => de(V(t).pattern)), W(e, n);
			}, te = /* @__PURE__ */ M(() => _h(V(t)));
			K(T, (e) => {
				V(te) && e(E);
			});
			var D = z(T, 2), O = (e) => {
				var n = Bh();
				H("click", n, () => x(V(t).pattern)), W(e, n);
			}, ne = /* @__PURE__ */ M(() => gh(V(t)));
			K(D, (e) => {
				V(ne) && e(O);
			});
			var re = z(D, 2), ae = (e) => {
				var n = Vh();
				H("click", n, () => S(V(t).pattern, V(t).origin === "inline")), W(e, n);
			}, oe = /* @__PURE__ */ M(() => vh(V(t)));
			K(re, (e) => {
				V(oe) && e(ae);
			}), j(v), j(_), j(r), B((e) => {
				G(a, V(t).pattern), G(s, V(t).artifact_type), J(p, 1, e, "svelte-13itdk2"), G(m, V(t).status);
			}, [() => di(g(V(t).status))]), H("click", y, () => ee(V(t).pattern)), W(e, r);
		}), j(o), j(i), j(t), W(e, t);
	};
	K(Ve, (e) => {
		V(a) ? V(r).length === 0 ? e(Ue, 1) : e(Ke, -1) : e(He);
	}), j(Be), j(Ie);
	var qe = z(Ie, 2), Je = I(qe), Ye = z(I(Je), 2), Xe = (e) => {
		var t = Gh(), n = L(t), r = R(I(n), !0);
		we(), j(n);
		var i = z(n, 2), a = (e) => {
			W(e, Wh());
		};
		K(i, (e) => {
			V(ve) && e(a);
		}), B(() => G(r, V(_e).length)), W(e, t);
	};
	K(Ye, (e) => {
		V(ye) && !V(be) && e(Xe);
	}), j(Je);
	var Ze = z(Je, 2), Qe = z(I(Ze), 2), $e = (e) => {
		var t = Ph(), n = R(t);
		B(() => G(n, `Scanning the host for ${Q.world ?? ""}.`)), W(e, t);
	}, et = (e) => {
		var t = Kh(), n = R(t);
		B(() => G(n, `Could not list what is on this host: ${V(be) ?? ""}`)), W(e, t);
	}, tt = (e) => {
		W(e, qh());
	}, nt = (e) => {
		var t = Qh(), r = L(t), i = I(r), a = z(I(i), 2);
		Ai(a), j(i);
		var o = z(i, 2), s = z(I(o), 2), c = I(s);
		c.value = c.__value = "", q(z(c), 16, () => V(A), (e) => e, (e, t) => {
			var n = Jh(), r = R(n, !0), i = {};
			B(() => {
				G(r, t), i !== (i = t) && (n.value = (n.__value = i) ?? "");
			}), W(e, n);
		}), j(s), Si(s), j(o), j(r);
		var l = z(r, 2), u = (e) => {
			W(e, Yh());
		}, d = (e) => {
			var t = Uh(), r = I(t), i = I(r);
			Dh(I(i)), j(i);
			var a = z(i);
			q(a, 21, () => V(Se), (e) => e.ref, (e, t) => {
				var r = Zh(), i = I(r), a = R(i, !0), o = z(i), s = R(o, !0), c = z(o), l = I(c), u = R(l, !0), d = R(z(l, 2));
				j(c);
				var f = z(c), p = I(f), m = R(p, !0);
				j(f);
				var h = z(f);
				n(h, () => V(t).reflections, () => V(t).scorecard);
				var _ = z(h), v = I(_), y = I(v), b = z(y, 2), x = (e) => {
					var n = Xh(), r = L(n), i = z(r, 2);
					H("click", r, () => Ae(V(t).ref, "good")), H("click", i, () => Ae(V(t).ref, "bad")), W(e, n);
				}, S = /* @__PURE__ */ M(() => wh(V(t)));
				K(b, (e) => {
					V(S) && e(x);
				}), j(v), j(_), j(r), B((e) => {
					G(a, V(t).name), G(s, V(t).artifact_type), G(u, V(t).served_by), G(d, `from ${V(t).source ?? ""}`), J(p, 1, e, "svelte-13itdk2"), Y(p, "title", `Not in the ledger; found in ${V(t).source}`), G(m, V(t).status);
				}, [() => di(g(V(t).status))]), H("click", y, () => ke(V(t).ref)), W(e, r);
			}), j(a), j(r), j(t), W(e, t);
		};
		K(l, (e) => {
			V(Se).length === 0 ? e(u) : e(d, -1);
		}), Fi(a, () => V(k), (e) => F(k, e)), Ci(s, () => V(xe), (e) => F(xe, e)), W(e, t);
	};
	K(Qe, (e) => {
		V(ye) ? V(be) ? e(et, 1) : V(_e).length === 0 ? e(tt, 2) : e(nt, -1) : e($e);
	}), j(Ze), j(qe);
	var rt = z(qe, 2), it = I(rt), ot = z(I(it), 2), st = R(I(ot), !0);
	we(), j(ot), j(it);
	var ct = z(it, 2), lt = I(ct), ut = (e) => {
		W(e, $h());
	}, dt = (e) => {
		var t = rg(), n = L(t), r = z(I(n), 2);
		Ai(r), j(n);
		var i = z(n, 2), a = (e) => {
			var t = Ph(), n = R(t);
			B((e) => G(n, `No lesson matches "${e ?? ""}".`), [() => V(l).trim()]), W(e, t);
		}, o = (e) => {
			var t = ng(), n = L(t);
			q(n, 21, () => V(h), (e) => e.pattern, (e, t) => {
				var n = eg(), r = I(n), i = I(r), a = R(i, !0), o = R(z(i, 2));
				j(r);
				var s = R(z(r, 2), !0);
				j(n), B((e) => {
					G(a, V(t).pattern), G(o, `· ${e ?? ""}`), G(s, V(t).items[0].text);
				}, [() => ec(V(t).items.length, "lesson")]), W(e, n);
			}), j(n);
			var r = z(n, 2), i = (e) => {
				var t = tg(), n = I(t), r = R(n);
				j(t), B(() => G(r, `Show all ${V(m).length ?? ""}`)), H("click", n, () => F(u, !0)), W(e, t);
			};
			K(r, (e) => {
				V(m).length > V(h).length && e(i);
			}), W(e, t);
		};
		K(i, (e) => {
			V(m).length === 0 ? e(a) : e(o, -1);
		}), Fi(r, () => V(l), (e) => F(l, e)), W(e, t);
	};
	K(lt, (e) => {
		V(i).length === 0 ? e(ut) : e(dt, -1);
	}), j(ct), j(rt);
	var ft = z(rt, 2);
	mh(ft, {});
	var pt = z(ft, 2);
	bl(pt, {
		title: "Lessons waiting for delivery",
		get open() {
			return V(u);
		},
		set open(e) {
			F(u, e, !0);
		},
		children: (e, t) => {
			var n = sg(), r = L(n), i = z(I(r), 2);
			Ai(i), j(r);
			var a = z(r, 2), o = (e) => {
				var t = Ph(), n = R(t);
				B((e) => G(n, `No lesson matches "${e ?? ""}".`), [() => V(l).trim()]), W(e, t);
			}, s = (e) => {
				var t = og();
				q(t, 21, () => V(m), (e) => e.pattern, (e, t) => {
					var n = ag(), r = I(n), i = I(r), a = R(i, !0), o = R(z(i, 2));
					j(r), q(z(r, 2), 17, () => V(t).items, Yr, (e, t) => {
						var n = ig(), r = R(n, !0);
						B(() => G(r, V(t).text)), W(e, n);
					}), j(n), B((e) => {
						G(a, V(t).pattern), G(o, `· ${e ?? ""}`);
					}, [() => ec(V(t).items.length, "lesson")]), W(e, n);
				}), j(t), W(e, t);
			};
			K(a, (e) => {
				V(m).length === 0 ? e(o) : e(s, -1);
			}), Fi(i, () => V(l), (e) => F(l, e)), W(e, n);
		},
		$$slots: { default: !0 }
	});
	var mt = z(pt, 2);
	bl(mt, {
		title: "Preview",
		get open() {
			return V(C);
		},
		set open(e) {
			F(C, e, !0);
		},
		children: (e, t) => {
			var n = Fr(), r = L(n), i = (e) => {
				W(e, cg());
			}, a = (e) => {
				var t = Kh(), n = R(t);
				B(() => G(n, `Could not load the preview: ${V(E) ?? ""}`)), W(e, t);
			}, o = (e) => {
				var t = ug(), n = L(t), r = I(n), i = R(r, !0), a = z(r, 2), o = R(a, !0), s = z(a, 2), c = R(s, !0);
				j(n);
				var l = z(n, 2), u = (e) => {
					W(e, lg());
				};
				K(l, (e) => {
					V(T).matches_default_branch || e(u);
				});
				var d = R(z(l, 2), !0);
				B(() => {
					G(i, V(T).artifact_type), G(o, V(T).path), J(s, 1, di(V(T).live ? "chip ok" : "chip warn")), G(c, V(T).live ? "live" : "not active"), G(d, V(T).body);
				}), W(e, t);
			};
			K(r, (e) => {
				V(w) ? e(i) : V(E) ? e(a, 1) : V(T) && e(o, 2);
			}), W(e, n);
		},
		$$slots: { default: !0 }
	});
	var ht = z(mt, 2);
	bl(ht, {
		title: "Preview",
		get open() {
			return V(Te);
		},
		set open(e) {
			F(Te, e, !0);
		},
		children: (e, t) => {
			var n = Fr(), r = L(n), i = (e) => {
				W(e, dg());
			}, a = (e) => {
				var t = Kh(), n = R(t);
				B(() => G(n, `Could not load the preview: ${V(Oe) ?? ""}`)), W(e, t);
			}, o = (e) => {
				var t = pg(), n = L(t), r = I(n), i = R(r, !0), a = z(r, 2), o = R(a, !0), s = z(a, 2), c = (e) => {
					W(e, fg());
				};
				K(s, (e) => {
					V(De).truncated && e(c);
				}), j(n);
				var l = R(z(n, 2), !0);
				B(() => {
					G(i, V(De).ref), G(o, V(De).path), G(l, V(De).body);
				}), W(e, t);
			};
			K(r, (e) => {
				V(Ee) ? e(i) : V(Oe) ? e(a, 1) : V(De) && e(o, 2);
			}), W(e, n);
		},
		$$slots: { default: !0 }
	});
	var gt = z(ht, 2);
	bl(gt, {
		title: "Refine",
		get open() {
			return V(ae);
		},
		set open(e) {
			F(ae, e, !0);
		},
		children: (e, t) => {
			var n = Fr(), r = L(n), i = (e) => {
				var t = gg(), n = L(t), r = R(z(I(n)), !0);
				we(), j(n);
				var i = z(n, 2), a = z(I(i), 2);
				at(a), Y(a, "maxlength", 4e3);
				var o = R(z(a, 2));
				j(i);
				var s = z(i, 2), c = (e) => {
					var t = Kh(), n = R(t);
					B(() => G(n, `Could not refine ${V(oe) ?? ""}: ${V(le) ?? ""}`)), W(e, t);
				};
				K(s, (e) => {
					V(le) && e(c);
				});
				var l = z(s, 2), u = I(l), d = (e) => {
					W(e, mg());
				}, f = (e) => {
					var t = hg(), n = L(t), r = z(n, 2);
					H("click", n, fe), H("click", r, pe), W(e, t);
				};
				K(u, (e) => {
					V(ce) ? e(d) : e(f, -1);
				}), j(l), B(() => {
					G(r, V(oe)), a.disabled = V(ce), G(o, `${V(se).length ?? ""} / 4000`);
				}), Fi(a, () => V(se), (e) => F(se, e)), W(e, t);
			};
			K(r, (e) => {
				V(oe) && e(i);
			}), W(e, n);
		},
		$$slots: { default: !0 }
	});
	var _t = z(gt, 2);
	bl(_t, {
		title: "Verify",
		get open() {
			return V(te);
		},
		set open(e) {
			F(te, e, !0);
		},
		children: (e, t) => {
			var n = Fr(), r = L(n), i = (e) => {
				W(e, _g());
			}, a = (e) => {
				var t = Kh(), n = R(t);
				B(() => G(n, `Could not verify: ${V(ne) ?? ""}`)), W(e, t);
			}, o = (e) => {
				var t = xg(), n = L(t), r = I(n), i = I(r), a = R(i, !0);
				we(2), j(r);
				var o = z(r, 2), s = I(o), c = R(s, !0), l = R(z(s, 2));
				j(o);
				var u = z(o, 2), d = I(u), f = R(d, !0), p = R(z(d, 2));
				j(u);
				var m = z(u, 2), h = (e) => {
					var t = vg(), n = I(t), r = R(n, !0), i = R(z(n, 2));
					j(t), B(() => {
						J(n, 1, di(V(O).offline.gate.fires ? "chip ok" : "chip err")), G(r, V(O).offline.gate.fires ? "pass" : "fail"), G(i, `Gate: ${V(O).offline.gate.verdict ?? ""}`);
					}), W(e, t);
				};
				K(m, (e) => {
					V(O).offline.gate && e(h);
				}), j(n);
				var g = z(n, 4), _ = (e) => {
					var t = Kh(), n = R(t);
					B(() => G(n, `Type check failed: ${V(O).type_check.error ?? ""}`)), W(e, t);
				}, v = (e) => {
					var t = Ph(), n = R(t);
					B(() => G(n, `Skipped: ${V(O).type_check.skipped ?? ""}`)), W(e, t);
				}, y = (e) => {
					var t = bg(), n = L(t), r = z(I(n)), i = R(r, !0), a = R(z(r, 2), !0);
					we(), j(n);
					var o = z(n, 2), s = R(o, !0), c = z(o, 2), l = (e) => {
						var t = yg(), n = I(t), r = R(n);
						j(t), B(() => G(r, `Rehome to ${V(me) ?? ""}`)), H("click", n, he), W(e, t);
					};
					K(c, (e) => {
						V(me) && e(l);
					}), B(() => {
						G(i, V(O).type_check.current_type), G(a, V(O).type_check.router_type), G(s, V(O).type_check.reason);
					}), W(e, t);
				};
				K(g, (e) => {
					"error" in V(O).type_check ? e(_) : "skipped" in V(O).type_check ? e(v, 1) : e(y, -1);
				}), B((e) => {
					J(i, 1, di(V(O).offline.exists ? "chip ok" : "chip err")), G(a, V(O).offline.exists ? "pass" : "fail"), J(s, 1, di(V(O).offline.live.live ? "chip ok" : "chip err")), G(c, V(O).offline.live.live ? "pass" : "fail"), G(l, `Live: ${V(O).offline.live.detail ?? ""}`), J(d, 1, di(V(O).offline.lint.length === 0 ? "chip ok" : "chip err")), G(f, V(O).offline.lint.length === 0 ? "pass" : "fail"), G(p, `Lint: ${e ?? ""}`);
				}, [() => V(O).offline.lint.length === 0 ? "clean" : V(O).offline.lint.join("; ")]), W(e, t);
			};
			K(r, (e) => {
				V(D) ? e(i) : V(ne) ? e(a, 1) : V(O) && e(o, 2);
			}), W(e, n);
		},
		$$slots: { default: !0 }
	});
	var vt = z(_t, 2), yt = I(vt), bt = R(z(I(yt), 4));
	j(yt);
	var xt = z(yt, 2), St = I(xt), Ct = z(I(St), 2);
	Ai(Ct), we(2), j(St);
	var N = z(St, 2), wt = z(I(N), 2), Tt = I(wt);
	Tt.value = Tt.__value = "good";
	var Et = z(Tt);
	Et.value = Et.__value = "bad", j(wt), Si(wt), j(N);
	var Dt = z(N, 2), Ot = z(I(Dt), 2);
	Ai(Ot), we(2), j(Dt);
	var kt = R(z(Dt, 2));
	j(xt), j(vt), B(() => {
		G(st, V(i).length), G(bt, `Counts towards the scorecard for ${Q.world ?? ""}`);
	}), H("click", Pe, je), H("click", Fe, b), Fi(Ct, () => V(o), (e) => F(o, e)), Ci(wt, () => V(c), (e) => F(c, e)), Fi(Ot, () => V(s), (e) => F(s, e)), H("click", kt, ge), W(e, Me), Ge();
}
wr(["click"]);
//#endregion
//#region src/panes/Loop.svelte
var Tg = /* @__PURE__ */ U("<div class=\"empty cta svelte-vsjfxp\"><strong class=\"svelte-vsjfxp\"> </strong> Run it once to see reflections, trends and the curriculum plan fill in below. <button class=\"primary\"> </button></div>"), Eg = /* @__PURE__ */ U("<tr><td><!></td><td class=\"num\"><!></td><td class=\"num\"><!></td><td class=\"num\"><!></td></tr>"), Dg = /* @__PURE__ */ U("<div class=\"table-wrap\"><table><thead><tr><th>Time</th><th class=\"num\">Reflected</th><th class=\"num\">Failed</th><th class=\"num\">Skipped</th></tr></thead><tbody></tbody></table></div>"), Og = /* @__PURE__ */ U("<p class=\"notice error\"> </p>"), kg = /* @__PURE__ */ U("<div class=\"empty\"><strong>No worker run recorded yet.</strong></div>"), Ag = /* @__PURE__ */ U("<tr><td> </td><td class=\"num\"> </td><td> </td><td class=\"num\"> </td></tr>"), jg = /* @__PURE__ */ U("<div class=\"grid\"><!> <!> <!></div>"), Mg = /* @__PURE__ */ U("<span class=\"chip\">threshold <strong> </strong></span>"), Ng = /* @__PURE__ */ U("<li><!></li>"), Pg = /* @__PURE__ */ U("<ul class=\"list\"></ul>"), Fg = /* @__PURE__ */ U("<div class=\"empty\"><strong>Nothing to plan.</strong> No pattern crossed a curriculum threshold this pass.</div>"), Ig = /* @__PURE__ */ U("<div class=\"muted\"> </div>"), Lg = /* @__PURE__ */ U("<li><div class=\"row__title\"><span class=\"mono grow\"> </span> <span class=\"chip\">count <strong> </strong></span> <span class=\"chip\">watermark <strong> </strong></span></div> <!> <!></li>"), Rg = /* @__PURE__ */ U("<div class=\"section-title\"> <span class=\"chip\"><strong> </strong></span></div> <ul class=\"list\"></ul>", 1), zg = /* @__PURE__ */ U("<div class=\"toolbar\"><button class=\"primary\">Run worker</button> <button>Run curriculum</button> <button>Refresh</button></div> <!> <!> <div class=\"panel\"><div class=\"panel__head\"><h3>Recent runs</h3></div> <div class=\"panel__body\"><!></div></div> <div class=\"panel\"><div class=\"panel__head\"><h3>14-day trend</h3></div> <div class=\"panel__body\"><!></div></div> <div class=\"panel\"><div class=\"panel__head\"><h3>Curriculum plan</h3> <!></div> <div class=\"panel__body\"><!></div></div>", 1), Bg = {
	hash: "svelte-vsjfxp",
	code: ".cta.svelte-vsjfxp {display:flex;flex-wrap:wrap;align-items:center;gap:0.6rem;margin-bottom:1rem;}.cta.svelte-vsjfxp strong:where(.svelte-vsjfxp) {display:block;width:100%;}"
};
function Vg(e, t) {
	We(t, !0), si(e, Bg);
	let n = [
		"promote",
		"refine",
		"escalate",
		"observing",
		"retire-candidate",
		"over-cap",
		"below-threshold",
		"done"
	], r = /* @__PURE__ */ P(null), i = /* @__PURE__ */ P(Xt({ status: "loading" })), a = /* @__PURE__ */ P(Xt({ status: "loading" })), o = /* @__PURE__ */ P(Xt({ status: "loading" })), s = /* @__PURE__ */ P(!1), c = !1, l = /* @__PURE__ */ M(() => {
		if (V(i).status !== "ok") return [];
		let e = /* @__PURE__ */ new Map();
		for (let t of V(i).data.actions) {
			let n = e.get(t.action) ?? [];
			n.push(t), e.set(t.action, n);
		}
		return n.filter((t) => e.has(t)).map((t) => ({
			kind: t,
			actions: e.get(t)
		}));
	});
	function u(e) {
		let t = e.replace(/-/g, " ");
		return t.charAt(0).toUpperCase() + t.slice(1);
	}
	async function d() {
		try {
			F(r, await Z("worker.status", {}), !0);
		} catch (e) {
			F(r, null), $(`could not load worker status: ${e.message}`);
		}
	}
	async function f() {
		F(i, { status: "loading" }, !0);
		try {
			let e = await Z("curriculum.plan", { world: Q.world });
			F(i, {
				status: "ok",
				data: e
			}, !0);
		} catch (e) {
			F(i, {
				status: "error",
				error: e.message
			}, !0);
		}
	}
	function p(e) {
		try {
			let t = JSON.parse(e);
			return t.action !== "run" || typeof t.ts != "string" || typeof t.reflected != "number" || typeof t.failed != "number" || typeof t.skipped != "number" ? null : {
				ts: t.ts,
				reflected: t.reflected,
				failed: t.failed,
				skipped: t.skipped
			};
		} catch {
			return null;
		}
	}
	async function m() {
		F(a, { status: "loading" }, !0);
		try {
			let e = (await Z("logs.tail", {
				name: "worker",
				lines: 2e3
			})).lines.map(p).filter((e) => e !== null);
			F(a, {
				status: "ok",
				runs: e.slice(-10).reverse()
			}, !0);
		} catch (e) {
			F(a, {
				status: "error",
				error: e.message
			}, !0);
		}
	}
	async function h() {
		F(o, { status: "loading" }, !0);
		try {
			let e = await Z("history.series", {
				world: Q.world,
				days: 14
			});
			F(o, {
				status: "ok",
				data: e
			}, !0);
		} catch (e) {
			F(o, {
				status: "error",
				error: e.message
			}, !0);
		}
	}
	async function g() {
		try {
			let e = await Z("loop.run", { world: Q.world });
			$(`worker started (pid ${e.pid}), log at ${e.log}`, "ok");
		} catch (e) {
			$(`could not start worker: ${e.message}`);
		}
	}
	async function _() {
		try {
			let e = await Z("curriculum.run", { world: Q.world });
			$(`curriculum started (pid ${e.pid}), log at ${e.log}`, "ok");
		} catch (e) {
			$(`could not start curriculum: ${e.message}`);
		}
	}
	function v(e) {
		return new Promise((t) => setTimeout(t, e));
	}
	async function y(e) {
		let t = Date.now() + 6e4;
		for (; Date.now() < t && !c;) {
			if (await v(3e3), c) return;
			if (await d(), Rs(e, V(r)?.last_run ?? null)) {
				await Promise.all([m(), h()]);
				return;
			}
		}
	}
	async function b() {
		F(s, !0);
		let e = V(r)?.last_run ?? null;
		try {
			let t = await Z("loop.run", { world: Q.world });
			$(`worker started (pid ${t.pid}), log at ${t.log}`, "ok"), await y(e);
		} catch (e) {
			$(`could not start worker: ${e.message}`);
		} finally {
			F(s, !1);
		}
	}
	Ui(() => {
		d(), f(), m(), h();
	}), Wi(() => {
		c = !0;
	});
	var x = zg(), S = L(x), C = I(S), w = z(C, 2), T = z(w, 2);
	j(S);
	var E = z(S, 2), ee = (e) => {
		var t = Tg(), n = I(t), i = R(n, !0), a = z(n, 2), o = R(a, !0);
		j(t), B((e) => {
			G(i, e), a.disabled = V(s), G(o, V(s) ? "Starting..." : "Run once now");
		}, [() => zs(oa.gateway, V(r).done)]), H("click", a, b), W(e, t);
	};
	K(E, (e) => {
		V(r) && !V(r).last_run && e(ee);
	});
	var te = z(E, 2);
	kc(te, { get status() {
		return V(r);
	} });
	var D = z(te, 2), O = z(I(D), 2), ne = I(O), re = (e) => {
		var t = Dg(), n = I(t), r = z(I(n));
		q(r, 20, () => Array.from({ length: 4 }), Yr, (e, t) => {
			var n = Eg(), r = I(n);
			jc(I(r), { width: "11ch" }), j(r);
			var i = z(r);
			jc(I(i), { width: "2ch" }), j(i);
			var a = z(i);
			jc(I(a), { width: "2ch" }), j(a);
			var o = z(a);
			jc(I(o), { width: "2ch" }), j(o), j(n), W(e, n);
		}), j(r), j(n), j(t), W(e, t);
	}, ie = (e) => {
		var t = Og(), n = R(t);
		B(() => G(n, `Could not load recent runs: ${V(a).error ?? ""}`)), W(e, t);
	}, ae = (e) => {
		W(e, kg());
	}, oe = (e) => {
		var t = Dg(), n = I(t), r = z(I(n));
		q(r, 21, () => V(a).runs, (e) => e.ts, (e, t) => {
			var n = Ag(), r = I(n), i = R(r, !0), a = z(r), o = R(a, !0), s = z(a);
			let c;
			var l = R(s, !0), u = R(z(s), !0);
			j(n), B((e) => {
				G(i, e), G(o, V(t).reflected), c = J(s, 1, "num", null, c, { "error-text": V(t).failed > 0 }), G(l, V(t).failed), G(u, V(t).skipped);
			}, [() => Qs(V(t).ts)]), W(e, n);
		}), j(r), j(n), j(t), W(e, t);
	};
	K(ne, (e) => {
		V(a).status === "loading" ? e(re) : V(a).status === "error" ? e(ie, 1) : V(a).runs.length === 0 ? e(ae, 2) : e(oe, -1);
	}), j(O), j(D);
	var se = z(D, 2), ce = z(I(se), 2), le = I(ce), ue = (e) => {
		var t = jg(), n = I(t);
		jc(n, { height: "80px" });
		var r = z(n, 2);
		jc(r, { height: "80px" }), jc(z(r, 2), { height: "80px" }), j(t), W(e, t);
	}, de = (e) => {
		var t = Og(), n = R(t);
		B(() => G(n, `Could not load history: ${V(o).error ?? ""}`)), W(e, t);
	}, fe = (e) => {
		var t = jg(), n = I(t);
		{
			let e = /* @__PURE__ */ M(() => [{
				label: "Runs",
				tone: "muted",
				points: V(o).data.series.worker_runs
			}]);
			tl(n, {
				title: "Worker runs",
				height: 80,
				get series() {
					return V(e);
				}
			});
		}
		var r = z(n, 2);
		{
			let e = /* @__PURE__ */ M(() => [{
				label: "Reflections",
				tone: "accent",
				points: V(o).data.series.reflections
			}]);
			tl(r, {
				title: "Reflections",
				height: 80,
				get series() {
					return V(e);
				}
			});
		}
		var i = z(r, 2);
		{
			let e = /* @__PURE__ */ M(() => [{
				label: "Failed",
				tone: "err",
				points: V(o).data.series.sessions_failed
			}]);
			tl(i, {
				title: "Sessions failed",
				height: 80,
				get series() {
					return V(e);
				}
			});
		}
		j(t), W(e, t);
	};
	K(le, (e) => {
		V(o).status === "loading" ? e(ue) : V(o).status === "error" ? e(de, 1) : e(fe, -1);
	}), j(ce), j(se);
	var pe = z(se, 2), me = I(pe), he = z(I(me), 2), ge = (e) => {
		var t = Mg(), n = R(z(I(t)), !0);
		j(t), B(() => G(n, V(i).data.threshold)), W(e, t);
	};
	K(he, (e) => {
		V(i).status === "ok" && e(ge);
	}), j(me);
	var _e = z(me, 2), ve = I(_e), ye = (e) => {
		var t = Pg();
		q(t, 20, () => Array.from({ length: 3 }), Yr, (e, t) => {
			var n = Ng();
			jc(I(n), { width: "60%" }), j(n), W(e, n);
		}), j(t), W(e, t);
	}, be = (e) => {
		var t = Og(), n = R(t);
		B(() => G(n, `Could not load the curriculum plan: ${V(i).error ?? ""}`)), W(e, t);
	}, k = (e) => {
		W(e, Fg());
	}, xe = (e) => {
		var t = Fr();
		q(L(t), 17, () => V(l), (e) => e.kind, (e, t) => {
			var n = Rg(), r = L(n), i = I(r), a = z(i), o = R(I(a), !0);
			j(a), j(r);
			var s = z(r, 2);
			q(s, 21, () => V(t).actions, (e) => e.pattern, (e, t) => {
				var n = Lg(), r = I(n), i = I(r), a = R(i, !0), o = z(i, 2), s = R(z(I(o)), !0);
				j(o);
				var c = z(o, 2), l = R(z(I(c)), !0);
				j(c), j(r);
				var u = z(r, 2), d = (e) => {
					var n = Ig(), r = R(n, !0);
					B(() => G(r, V(t).reason)), W(e, n);
				};
				K(u, (e) => {
					V(t).reason && e(d);
				});
				var f = z(u, 2), p = (e) => {
					var n = Ig(), r = R(n);
					B(() => G(r, `Feedback: ${V(t).feedback ?? ""}`)), W(e, n);
				};
				K(f, (e) => {
					V(t).feedback && e(p);
				}), j(n), B(() => {
					G(a, V(t).pattern), G(s, V(t).count), G(l, V(t).watermark);
				}), W(e, n);
			}), j(s), B((e) => {
				G(i, `${e ?? ""} `), G(o, V(t).actions.length);
			}, [() => u(V(t).kind)]), W(e, n);
		}), W(e, t);
	};
	K(ve, (e) => {
		V(i).status === "loading" ? e(ye) : V(i).status === "error" ? e(be, 1) : V(i).data.actions.length === 0 ? e(k, 2) : e(xe, -1);
	}), j(_e), j(pe), H("click", C, g), H("click", w, _), H("click", T, d), W(e, x), Ge();
}
wr(["click"]);
//#endregion
//#region src/components/models/types.ts
var Hg = [
	"critic",
	"drafter",
	"judge"
], Ug = {
	critic: "Critic",
	drafter: "Drafter",
	judge: "Judge"
};
function Wg(e) {
	return e === null ? {
		dot: "warn",
		tone: "warn-text",
		text: "Unknown"
	} : e ? {
		dot: "ok",
		tone: "ok-text",
		text: "Reachable"
	} : {
		dot: "err",
		tone: "error-text",
		text: "Unreachable"
	};
}
function Gg(e) {
	return e.kind === "claude-cli" ? "claude -p" : e.base_url ?? "no base_url set";
}
//#endregion
//#region src/components/models/RoleCard.svelte
var Kg = /* @__PURE__ */ U("<span class=\"reach svelte-fo06e5\"><span></span> <span> </span></span>"), qg = /* @__PURE__ */ U("<!> <div><!></div>", 1), Jg = /* @__PURE__ */ U("<span class=\"mono\"> </span>"), Yg = /* @__PURE__ */ U("<span> </span>"), Xg = /* @__PURE__ */ U("<p> </p>"), Zg = /* @__PURE__ */ U("<p class=\"meta role-card__meta svelte-fo06e5\"><span class=\"mono\"> </span> <!> <!></p> <!>", 1), Qg = /* @__PURE__ */ U("<p class=\"muted\"> </p>"), $g = /* @__PURE__ */ U("<option> </option>"), e_ = /* @__PURE__ */ U("<div class=\"panel role-card\"><div class=\"panel__head\"><h4> </h4> <span class=\"spacer\"></span> <!></div> <div class=\"panel__body\"><!> <div class=\"role-card__switch-row svelte-fo06e5\"><label class=\"control role-card__switch svelte-fo06e5\"><span>Endpoint</span> <select class=\"svelte-fo06e5\"><option> </option><!></select></label> <button>Apply</button></div></div></div>"), t_ = {
	hash: "svelte-fo06e5",
	code: "\n  /* models */.role-card__meta.svelte-fo06e5 {margin-bottom:0.5rem;}\n\n  /* Reused from Models.svelte's own scoped copy: Svelte styles don't leak\n     across components, so a .reach span rendered inside this component got\n     none of it, and the dot stayed a zero-width inline element with only its\n     box-shadow visible, a thin bar instead of a round dot. */.reach.svelte-fo06e5 {display:inline-flex;align-items:center;gap:0.35rem;font-size:var(--fs-xs);}.role-card__switch-row.svelte-fo06e5 {display:flex;align-items:center;flex-wrap:wrap;gap:0.5rem;margin:0.6rem 0 0.5rem;}.role-card__switch.svelte-fo06e5 {max-width:none;flex:1 1 10rem;min-width:0;margin:0;}\n\n  /* min-width: 0 lets the select shrink inside the flex row instead of\n     forcing the card wider; width: 100% plus the ellipsis then truncates a\n     long endpoint name instead of overflowing the card edge. */.role-card__switch.svelte-fo06e5 select:where(.svelte-fo06e5) {min-width:0;width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}"
};
function n_(e, t) {
	We(t, !0), si(e, t_);
	let n = /* @__PURE__ */ M(() => t.selected), r = /* @__PURE__ */ M(() => t.status ? Wg(t.status.reachable) : null);
	var i = e_(), a = I(i), o = I(a), s = R(o, !0), c = z(o, 4), l = (e) => {
		jc(e, {
			width: "4.5rem",
			height: "1rem"
		});
	}, u = (e) => {
		var t = Kg(), n = I(t), i = z(n, 2), a = R(i, !0);
		j(t), B(() => {
			J(n, 1, `dot ${V(r).dot ?? ""}`, "svelte-fo06e5"), J(i, 1, di(V(r).tone), "svelte-fo06e5"), G(a, V(r).text);
		}), W(e, t);
	};
	K(c, (e) => {
		t.loading ? e(l) : V(r) && e(u, 1);
	}), j(a);
	var d = z(a, 2), f = I(d), p = (e) => {
		var t = qg(), n = L(t);
		jc(n, {
			height: "1rem",
			width: "80%"
		});
		var r = z(n, 2);
		vi(r, "", {}, { "margin-top": "0.4rem" }), jc(I(r), {
			height: "1rem",
			width: "55%"
		}), j(r), W(e, t);
	}, m = (e) => {
		var n = Zg(), r = L(n), i = I(r), a = R(i, !0), o = z(i, 2), s = (e) => {
			var n = Jg(), r = R(n, !0);
			B(() => G(r, t.model)), W(e, n);
		};
		K(o, (e) => {
			t.model && e(s);
		});
		var c = z(o, 2), l = (e) => {
			var n = Yg(), r = R(n, !0);
			B(() => {
				J(n, 1, `chip ${t.local ? "ok" : ""}`), G(r, t.local ? "local" : "hosted");
			}), W(e, n);
		};
		K(c, (e) => {
			t.local !== null && e(l);
		}), j(r);
		var u = z(r, 2), d = (e) => {
			var n = Xg(), r = R(n, !0);
			B(() => {
				J(n, 1, `notice ${t.status.reachable === !1 ? "error" : "warn"}`), G(r, t.status.error);
			}), W(e, n);
		};
		K(u, (e) => {
			t.status.error && e(d);
		}), B(() => G(a, t.status.name)), W(e, n);
	}, h = (e) => {
		var n = Qg(), r = R(n);
		B((e) => G(r, `No endpoint serves ${e ?? ""} yet.`), [() => t.label.toLowerCase()]), W(e, n);
	};
	K(f, (e) => {
		t.loading ? e(p) : t.status ? e(m, 1) : e(h, -1);
	});
	var g = z(f, 2), _ = I(g), v = z(I(_), 2), y = I(v), b = R(y);
	y.value = y.__value = "", q(z(y), 17, () => t.endpoints, (e) => e.name, (e, t) => {
		var n = $g(), r = R(n, !0), i = {};
		B(() => {
			G(r, V(t).name), i !== (i = V(t).name) && (n.value = (n.__value = i) ?? "");
		}), W(e, n);
	}), j(v), Si(v), j(_);
	var x = z(_, 2);
	j(g), j(d), j(i), B(() => {
		G(s, t.label), Y(_, "for", `role-card-${t.role}`), Y(v, "id", `role-card-${t.role}`), G(b, `Follow the active endpoint (${t.activeName ?? "none" ?? ""})`), x.disabled = V(n) === t.selected;
	}), Ci(v, () => V(n), (e) => F(n, e)), H("click", x, () => t.onApply(V(n))), W(e, i), Ge();
}
wr(["click"]);
//#endregion
//#region src/components/models/EndpointRow.svelte
var r_ = /* @__PURE__ */ U("<span class=\"badge accent\">active</span>"), i_ = /* @__PURE__ */ U("<span class=\"mono\"> </span>"), a_ = /* @__PURE__ */ U("<span class=\"muted\">no key needed</span>"), o_ = /* @__PURE__ */ U("<span class=\"chip\"> </span>"), s_ = /* @__PURE__ */ U("<span class=\"muted\">none</span>"), c_ = /* @__PURE__ */ U("<span class=\"reach svelte-1tid7l6\"><span class=\"dot busy\"></span><span class=\"muted\">Probing&hellip;</span></span>"), l_ = /* @__PURE__ */ U("<p class=\"endpoint-row__error svelte-1tid7l6\"> </p>"), u_ = /* @__PURE__ */ U("<span class=\"reach svelte-1tid7l6\"><span></span> <span> </span></span> <!>", 1), d_ = /* @__PURE__ */ U("<span class=\"muted\">Not checked yet</span>"), f_ = /* @__PURE__ */ U("<tr><td> <!></td><td> </td><td class=\"mono\"> </td><td><!></td><td><!></td><td><!></td><td><button>Probe</button></td></tr>"), p_ = {
	hash: "svelte-1tid7l6",
	code: "\n  /* models */.endpoint-row__error.svelte-1tid7l6 {margin:0.25rem 0 0;color:var(--err);font-size:var(--fs-xs);}\n\n  /* Scoped styles do not reach here from Models.svelte; without this the dot\n     is a zero-width inline span. Same fix as RoleCard. */.reach.svelte-1tid7l6 {display:inline-flex;align-items:center;gap:0.35rem;font-size:var(--fs-xs);}"
};
function m_(e, t) {
	We(t, !0), si(e, p_);
	let n = /* @__PURE__ */ M(() => t.status ? Wg(t.status.reachable) : null);
	var r = f_(), i = I(r), a = I(i), o = z(a), s = (e) => {
		W(e, r_());
	};
	K(o, (e) => {
		t.ep.name === t.activeName && e(s);
	}), j(i);
	var c = z(i), l = R(c, !0), u = z(c), d = R(u, !0), f = z(u), p = I(f), m = (e) => {
		var n = i_(), r = R(n, !0);
		B(() => G(r, t.ep.api_key_env)), W(e, n);
	}, h = (e) => {
		W(e, a_());
	};
	K(p, (e) => {
		t.ep.api_key_env ? e(m) : e(h, -1);
	}), j(f);
	var g = z(f), _ = I(g), v = (e) => {
		var n = Fr();
		q(L(n), 16, () => t.status.roles, (e) => e, (e, t) => {
			var n = o_(), r = R(n, !0);
			B(() => G(r, Ug[t])), W(e, n);
		}), W(e, n);
	}, y = (e) => {
		W(e, s_());
	};
	K(_, (e) => {
		t.status && t.status.roles.length > 0 ? e(v) : e(y, -1);
	}), j(g);
	var b = z(g), x = I(b), S = (e) => {
		W(e, c_());
	}, C = (e) => {
		var r = u_(), i = L(r), a = I(i), o = z(a, 2), s = R(o, !0);
		j(i);
		var c = z(i, 2), l = (e) => {
			var n = l_(), r = R(n, !0);
			B(() => G(r, t.status.error)), W(e, n);
		};
		K(c, (e) => {
			t.status?.error && e(l);
		}), B(() => {
			J(a, 1, `dot ${V(n).dot ?? ""}`, "svelte-1tid7l6"), J(o, 1, di(V(n).tone), "svelte-1tid7l6"), G(s, V(n).text);
		}), W(e, r);
	}, w = (e) => {
		W(e, d_());
	};
	K(x, (e) => {
		t.probing ? e(S) : V(n) ? e(C, 1) : e(w, -1);
	}), j(b);
	var T = R(z(b));
	j(r), B((e) => {
		G(a, `${t.ep.name ?? ""} `), G(l, t.ep.kind), G(d, e), T.disabled = t.probing;
	}, [() => Gg(t.ep)]), H("click", T, function(...e) {
		t.onProbe?.apply(this, e);
	}), W(e, r), Ge();
}
wr(["click"]);
//#endregion
//#region src/panes/Models.svelte
var h_ = /* @__PURE__ */ U("<div class=\"empty\"><strong>llm.yaml defines no endpoints.</strong> Run <code>sil init</code> to write a starter file, then reload this pane.</div>"), g_ = /* @__PURE__ */ U("<button> </button>"), __ = /* @__PURE__ */ U("<div class=\"panel\"><div class=\"panel__body table-wrap\"><table><thead><tr><th scope=\"col\">Endpoint</th><th scope=\"col\">Kind</th><th scope=\"col\">Base URL</th><th scope=\"col\">Key</th><th scope=\"col\">Roles</th><th scope=\"col\">Reachable</th><th scope=\"col\">Probe</th></tr></thead><tbody></tbody></table></div> <div class=\"panel__body endpoint-actions svelte-1k1ghrl\"></div></div>"), v_ = /* @__PURE__ */ U("<span class=\"control\">Checking every world now</span>"), y_ = /* @__PURE__ */ U("<div class=\"empty\"><strong>No world checked yet.</strong> Use Check all worlds to ask every world which endpoint it would pick and whether that endpoint answers.</div>"), b_ = /* @__PURE__ */ U("<span class=\"chip accent\"> </span> <span class=\"chip\"> </span> <span class=\"mono muted\"> </span> <span class=\"spacer\"></span> <span class=\"reach svelte-1k1ghrl\"><span></span> <span> </span></span>", 1), x_ = /* @__PURE__ */ U("<span class=\"muted\">No active endpoint</span>"), S_ = /* @__PURE__ */ U("<p class=\"notice error\"> </p>"), C_ = /* @__PURE__ */ U("<p class=\"notice warn\"> </p>"), w_ = /* @__PURE__ */ U("<div class=\"empty\"><strong>This world has no endpoints.</strong> Add one in the advanced editor below, then check again.</div>"), T_ = /* @__PURE__ */ U("<span class=\"badge accent\">active</span>"), E_ = /* @__PURE__ */ U("<span class=\"chip\"> </span>"), D_ = /* @__PURE__ */ U("<span class=\"muted\">none</span>"), O_ = /* @__PURE__ */ U("<tr><td> <!></td><td> </td><td class=\"mono\"> </td><td></td><td><span class=\"reach svelte-1k1ghrl\"><span></span> <span> </span></span></td></tr>"), k_ = /* @__PURE__ */ U("<div class=\"table-wrap\"><table><thead><tr><th scope=\"col\">Endpoint</th><th scope=\"col\">Kind</th><th scope=\"col\">Address</th><th scope=\"col\">Roles</th><th scope=\"col\">Reachable</th></tr></thead><tbody></tbody></table></div>"), A_ = /* @__PURE__ */ U("<!> <!> <!>", 1), j_ = /* @__PURE__ */ U("<div class=\"panel\"><div class=\"panel__head\"><h4> </h4> <!></div> <div class=\"panel__body\"><!></div></div>"), M_ = /* @__PURE__ */ U("<div class=\"toolbar\"><button>Reload</button> <button>Check endpoints</button></div> <p class=\"section-note\">Each endpoint carries its own model names, so switching provider never rewrites them. llm.yaml stores\n  only the name of the environment variable that holds a key, never the key value itself.</p> <h3 class=\"section-title\">Roles</h3> <div class=\"grid role-cards svelte-1k1ghrl\"></div> <h3 class=\"section-title\">Endpoints</h3> <!> <h3 class=\"section-title\">Provider status by world</h3> <div class=\"toolbar\"><button>Check all worlds</button> <!></div> <!> <!> <details class=\"panel advanced-editor svelte-1k1ghrl\"><summary class=\"svelte-1k1ghrl\">Advanced: edit llm.yaml</summary> <div class=\"panel__body\"><div class=\"field editor svelte-1k1ghrl\"><label for=\"llm-editor\">Endpoints and routing, JSON view</label> <textarea id=\"llm-editor\" spellcheck=\"false\" class=\"svelte-1k1ghrl\"></textarea> <span class=\"hint\">Edited as JSON. It is parsed and validated before it is written back to llm.yaml.</span></div> <div class=\"toolbar\"><button>Reload</button> <button class=\"primary\">Save raw llm.yaml</button></div></div></details>", 1), N_ = {
	hash: "svelte-1k1ghrl",
	code: "\n  /* models */.reach.svelte-1k1ghrl {display:inline-flex;align-items:center;gap:0.35rem;font-size:var(--fs-xs);}.role-cards.svelte-1k1ghrl {grid-template-columns:repeat(auto-fit, minmax(16rem, 1fr));margin-bottom:1.1rem;}.endpoint-actions.svelte-1k1ghrl {display:flex;flex-wrap:wrap;gap:0.5rem;border-top:1px solid var(--border);}.advanced-editor.svelte-1k1ghrl {margin-top:1.1rem;}.advanced-editor.svelte-1k1ghrl summary:where(.svelte-1k1ghrl) {cursor:pointer;padding:0.6rem 0.9rem;font-weight:600;}\n\n  /* The editor is the content of its panel, so it drops the .field measure. */.field.editor.svelte-1k1ghrl {max-width:none;}.field.editor.svelte-1k1ghrl textarea:where(.svelte-1k1ghrl) {width:100%;min-height:22rem;resize:vertical;}"
};
function P_(e, t) {
	We(t, !0), si(e, N_);
	let n = /* @__PURE__ */ P(null), r = /* @__PURE__ */ P(null), i = /* @__PURE__ */ P(!0), a = /* @__PURE__ */ P(""), o = /* @__PURE__ */ P(Xt([])), s = /* @__PURE__ */ P(!1), c = /* @__PURE__ */ P(Xt(/* @__PURE__ */ new Set())), l = /* @__PURE__ */ M(() => V(n)?.endpoints ?? []), u = /* @__PURE__ */ M(() => V(n)?.active ?? null), d = /* @__PURE__ */ M(() => V(n)?.role_endpoints ?? {});
	function f(e) {
		return {
			endpoints: (e.endpoints ?? []).map((e) => ({
				...e,
				models: e.models ?? {}
			})),
			active: e.active ?? null,
			role_endpoints: e.role_endpoints ?? {},
			local_models: e.local_models ?? [],
			models: e.models ?? {}
		};
	}
	async function p() {
		F(i, !0);
		try {
			let e = await Z("llm.get", {});
			F(n, f(e), !0), F(a, JSON.stringify(e, null, 2), !0);
		} catch (e) {
			$(`Could not load llm.yaml: ${e.message}`), F(i, !1);
			return;
		}
		await m(), F(i, !1);
	}
	async function m() {
		try {
			F(r, await Z("llm.status", { world: Q.world }), !0);
		} catch (e) {
			F(r, null), $(`Could not check the endpoints: ${e.message}`);
		}
	}
	async function h(e) {
		F(c, new Set(V(c)).add(e), !0);
		try {
			await m();
		} finally {
			let t = new Set(V(c));
			t.delete(e), F(c, t, !0);
		}
	}
	function g(e) {
		return V(r)?.endpoints.find((t) => t.name === e) ?? null;
	}
	function _(e) {
		return V(r)?.endpoints.find((t) => t.roles.includes(e)) ?? null;
	}
	function v(e) {
		return V(r)?.models[e] ?? null;
	}
	function y(e) {
		let t = v(e);
		return !t || !V(n) ? null : V(n).local_models.includes(t);
	}
	async function b(e, t) {
		try {
			await Z("llm.set", { llm: e }), $(t, "ok"), await p();
		} catch (e) {
			$(`Could not save llm.yaml: ${e.message}`);
		}
	}
	async function x(e) {
		try {
			await Z("llm.use", { endpoint: e }), $(`Every role now uses ${e}`, "ok"), await p();
		} catch (t) {
			$(`Could not switch to ${e}: ${t.message}`);
		}
	}
	async function S(e, t) {
		if (t === "") {
			if (!V(n)) return;
			let t = { ...V(n).role_endpoints };
			delete t[e], await b({
				...V(n),
				role_endpoints: t
			}, `${Ug[e]} follows the active endpoint`);
			return;
		}
		try {
			await Z("llm.use", {
				endpoint: t,
				role: e
			}), $(`${Ug[e]} now routes to ${t}`, "ok"), await p();
		} catch (n) {
			$(`Could not switch ${Ug[e]} to ${t}: ${n.message}`);
		}
	}
	async function C() {
		let e;
		try {
			e = JSON.parse(V(a));
		} catch (e) {
			$(`This is not valid JSON, fix it and save again: ${e.message}`);
			return;
		}
		try {
			await Z("llm.set", { llm: e }), $("llm.yaml saved", "ok"), await p();
		} catch (e) {
			$(`Could not save llm.yaml: ${e.message}`);
		}
	}
	async function w() {
		F(s, !0);
		let e = [];
		try {
			for (let t of Q.worldNames) try {
				let n = await Z("llm.status", { world: t });
				e.push({
					world: t,
					status: n,
					error: null
				});
			} catch (n) {
				e.push({
					world: t,
					status: null,
					error: n.message
				});
			}
			F(o, e, !0);
		} finally {
			F(s, !1);
		}
	}
	function T(e) {
		return e.endpoints.find((e) => e.active) ?? e.endpoints.find((t) => t.name === e.endpoint) ?? null;
	}
	Ui(p);
	var E = M_(), ee = L(E), te = I(ee), D = z(te, 2);
	j(ee);
	var O = z(ee, 6);
	q(O, 20, () => Hg, (e) => e, (e, t) => {
		{
			let n = /* @__PURE__ */ M(() => V(d)[t] ?? ""), r = /* @__PURE__ */ M(() => _(t)), a = /* @__PURE__ */ M(() => v(t)), o = /* @__PURE__ */ M(() => y(t));
			n_(e, {
				get role() {
					return t;
				},
				get label() {
					return Ug[t];
				},
				get endpoints() {
					return V(l);
				},
				get activeName() {
					return V(u);
				},
				get selected() {
					return V(n);
				},
				get status() {
					return V(r);
				},
				get model() {
					return V(a);
				},
				get local() {
					return V(o);
				},
				get loading() {
					return V(i);
				},
				onApply: (e) => S(t, e)
			});
		}
	}), j(O);
	var ne = z(O, 4), re = (e) => {
		jc(e, { height: "10rem" });
	}, ie = (e) => {
		W(e, h_());
	}, ae = (e) => {
		var t = __(), n = I(t), r = I(n), i = z(I(r));
		q(i, 21, () => V(l), (e) => e.name, (e, t) => {
			{
				let n = /* @__PURE__ */ M(() => g(V(t).name)), r = /* @__PURE__ */ M(() => V(c).has(V(t).name));
				m_(e, {
					get ep() {
						return V(t);
					},
					get status() {
						return V(n);
					},
					get activeName() {
						return V(u);
					},
					get probing() {
						return V(r);
					},
					onProbe: () => h(V(t).name)
				});
			}
		}), j(i), j(r), j(n);
		var a = z(n, 2);
		q(a, 21, () => V(l), (e) => e.name, (e, t) => {
			var n = g_(), r = R(n);
			B(() => G(r, `Use ${V(t).name ?? ""} for every role`)), H("click", n, () => x(V(t).name)), W(e, n);
		}), j(a), j(t), W(e, t);
	};
	K(ne, (e) => {
		V(i) ? e(re) : V(l).length === 0 ? e(ie, 1) : e(ae, -1);
	});
	var oe = z(ne, 4), se = I(oe), ce = z(se, 2), le = (e) => {
		W(e, v_());
	};
	K(ce, (e) => {
		V(s) && e(le);
	}), j(oe);
	var ue = z(oe, 2), de = (e) => {
		W(e, y_());
	};
	K(ue, (e) => {
		V(o).length === 0 && e(de);
	});
	var fe = z(ue, 2);
	q(fe, 17, () => V(o), (e) => e.world, (e, t) => {
		var n = j_(), r = I(n), i = I(r), a = R(i, !0), o = z(i, 2), s = (e) => {
			let n = /* @__PURE__ */ M(() => T(V(t).status));
			var r = Fr(), i = L(r), a = (e) => {
				let t = /* @__PURE__ */ M(() => Wg(V(n).reachable));
				var r = b_(), i = L(r), a = R(i, !0), o = z(i, 2), s = R(o, !0), c = z(o, 2), l = R(c, !0), u = z(c, 4), d = I(u), f = z(d, 2), p = R(f, !0);
				j(u), B((e) => {
					G(a, V(n).name), G(s, V(n).kind), G(l, e), J(d, 1, `dot ${V(t).dot ?? ""}`, "svelte-1k1ghrl"), J(f, 1, di(V(t).tone), "svelte-1k1ghrl"), G(p, V(t).text);
				}, [() => Gg(V(n))]), W(e, r);
			}, o = (e) => {
				W(e, x_());
			};
			K(i, (e) => {
				V(n) ? e(a) : e(o, -1);
			}), W(e, r);
		};
		K(o, (e) => {
			V(t).status && e(s);
		}), j(r);
		var c = z(r, 2), l = I(c), u = (e) => {
			var n = S_(), r = R(n);
			B(() => G(r, `Could not read this world: ${V(t).error ?? ""}`)), W(e, n);
		}, d = (e) => {
			let n = /* @__PURE__ */ M(() => T(V(t).status));
			var r = A_(), i = L(r), a = (e) => {
				var n = S_(), r = R(n, !0);
				B(() => G(r, V(t).status.error)), W(e, n);
			};
			K(i, (e) => {
				V(t).status.error && e(a);
			});
			var o = z(i, 2), s = (e) => {
				var t = C_(), r = R(t);
				B(() => G(r, `${V(n).name ?? ""}: ${V(n).error ?? ""}`)), W(e, t);
			};
			K(o, (e) => {
				V(n)?.error && e(s);
			});
			var c = z(o, 2), l = (e) => {
				W(e, w_());
			}, u = (e) => {
				var n = k_(), r = I(n), i = z(I(r));
				q(i, 21, () => V(t).status.endpoints, (e) => e.name, (e, t) => {
					let n = /* @__PURE__ */ M(() => Wg(V(t).reachable));
					var r = O_(), i = I(r), a = I(i), o = z(a), s = (e) => {
						W(e, T_());
					};
					K(o, (e) => {
						V(t).active && e(s);
					}), j(i);
					var c = z(i), l = R(c, !0), u = z(c), d = R(u, !0), f = z(u);
					q(f, 20, () => V(t).roles, (e) => e, (e, t) => {
						var n = E_(), r = R(n, !0);
						B(() => G(r, Ug[t])), W(e, n);
					}, (e) => {
						W(e, D_());
					}), j(f);
					var p = z(f), m = I(p), h = I(m), g = z(h, 2), _ = R(g, !0);
					j(m), j(p), j(r), B((e) => {
						G(a, `${V(t).name ?? ""} `), G(l, V(t).kind), G(d, e), J(h, 1, `dot ${V(n).dot ?? ""}`, "svelte-1k1ghrl"), J(g, 1, di(V(n).tone), "svelte-1k1ghrl"), G(_, V(n).text);
					}, [() => Gg(V(t))]), W(e, r);
				}), j(i), j(r), j(n), W(e, n);
			};
			K(c, (e) => {
				V(t).status.endpoints.length === 0 ? e(l) : e(u, -1);
			}), W(e, r);
		};
		K(l, (e) => {
			V(t).error ? e(u) : V(t).status && e(d, 1);
		}), j(c), j(n), B(() => G(a, V(t).world)), W(e, n);
	});
	var pe = z(fe, 2), me = z(I(pe), 2), he = I(me), ge = z(I(he), 2);
	at(ge), we(2), j(he);
	var _e = z(he, 2), ve = I(_e), ye = z(ve, 2);
	j(_e), j(me), j(pe), B(() => se.disabled = V(s)), H("click", te, p), H("click", D, m), H("click", se, w), Fi(ge, () => V(a), (e) => F(a, e)), H("click", ve, p), H("click", ye, C), W(e, E), Ge();
}
wr(["click"]);
//#endregion
//#region src/panes/Worlds.svelte
var F_ = /* @__PURE__ */ U("<span class=\"hint\">Read only here: this view holds only this gateway's world. Edit config.yaml with standalone <code>sil web</code> or the sil CLI.</span>"), I_ = /* @__PURE__ */ U("<span class=\"hint\">Edited as JSON. It is parsed and validated before it is written back to config.yaml.</span>"), L_ = /* @__PURE__ */ U("<button class=\"primary\">Save config</button>"), R_ = /* @__PURE__ */ U("<span class=\"chip\"><strong> </strong> in use</span>"), z_ = /* @__PURE__ */ U("<p class=\"muted\"> </p>"), B_ = /* @__PURE__ */ U("<div class=\"empty\"><strong>No aliases yet.</strong> An alias folds one pattern name into another, so reflections filed under a near duplicate name count towards the canonical pattern. Add the first pair below.</div>"), V_ = /* @__PURE__ */ U("<tr><td class=\"mono\"> </td><td class=\"mono\"> </td><td><button class=\"small danger\">Remove</button></td></tr>"), H_ = /* @__PURE__ */ U("<div class=\"table-wrap\"><table><thead><tr><th scope=\"col\">Alias</th><th scope=\"col\">Canonical pattern</th><th scope=\"col\">Actions</th></tr></thead><tbody></tbody></table></div>"), U_ = /* @__PURE__ */ U("<div class=\"panel\"><div class=\"panel__head\"><h3>config.yaml</h3> <span class=\"spacer\"></span> <span class=\"muted\">Applies to every world</span></div> <div class=\"panel__body\"><div class=\"field editor svelte-kk7y8y\"><label for=\"config-editor\">Configuration, JSON view</label> <textarea id=\"config-editor\" spellcheck=\"false\" class=\"svelte-kk7y8y\"></textarea> <!></div> <div class=\"toolbar\"><button>Reload</button> <!></div></div></div> <div class=\"panel\"><div class=\"panel__head\"><h3>Pattern aliases</h3> <span class=\"badge\"> </span> <!></div> <div class=\"panel__body\"><!> <div class=\"alias-add svelte-kk7y8y\"><div class=\"field svelte-kk7y8y\"><label for=\"alias-name\">Alias</label> <input id=\"alias-name\"/> <span class=\"hint\">The name to fold away</span></div> <div class=\"field svelte-kk7y8y\"><label for=\"alias-canonical\">Canonical pattern</label> <input id=\"alias-canonical\"/> <span class=\"hint\">The name that keeps the count</span></div> <button class=\"primary svelte-kk7y8y\">Add alias</button></div></div></div>", 1), W_ = {
	hash: "svelte-kk7y8y",
	code: "\n  /* The editor is the content of its panel, so it drops the .field measure. */.field.editor.svelte-kk7y8y {max-width:none;}.field.editor.svelte-kk7y8y textarea:where(.svelte-kk7y8y) {width:100%;min-height:22rem;resize:vertical;}.alias-add.svelte-kk7y8y {display:flex;align-items:flex-start;gap:0.75rem;flex-wrap:wrap;margin-top:0.9rem;}.alias-add.svelte-kk7y8y .field:where(.svelte-kk7y8y) {min-width:13rem;max-width:18rem;margin-bottom:0;}\n\n  /* Line the button up with the inputs rather than the labels above them. */.alias-add.svelte-kk7y8y button:where(.svelte-kk7y8y) {margin-top:1.35rem;}"
};
function G_(e, t) {
	We(t, !0), si(e, W_);
	let n = /* @__PURE__ */ P(""), r = /* @__PURE__ */ P(Xt({})), i = /* @__PURE__ */ P(!1), a = /* @__PURE__ */ P(""), o = /* @__PURE__ */ P(""), s = /* @__PURE__ */ M(() => Object.entries(V(r))), c = oa.gateway;
	async function l() {
		try {
			let e = await Z("config.get", {});
			F(n, JSON.stringify(e, null, 2), !0);
		} catch (e) {
			$(`Could not load config.yaml: ${e.message}`);
		}
	}
	async function u() {
		let e;
		try {
			e = JSON.parse(V(n));
		} catch (e) {
			$(`This is not valid JSON, fix it and save again: ${e.message}`);
			return;
		}
		try {
			await Z("config.set", { config: e }), $("config.yaml saved", "ok"), await l();
		} catch (e) {
			$(`Could not save config.yaml: ${e.message}`);
		}
	}
	async function d() {
		try {
			F(r, await Z("aliases.get", { world: Q.world }), !0);
		} catch (e) {
			$(`Could not load the aliases: ${e.message}`);
		} finally {
			F(i, !0);
		}
	}
	async function f(e) {
		let t = { ...V(r) };
		delete t[e];
		try {
			await Z("aliases.set", {
				world: Q.world,
				aliases: t
			}), await d();
		} catch (t) {
			$(`Could not remove ${e}: ${t.message}`);
		}
	}
	async function p() {
		let e = V(a).trim(), t = V(o).trim();
		if (!e || !t) {
			$("Fill in both the alias and the canonical pattern before adding it");
			return;
		}
		let n = {
			...V(r),
			[e]: t
		};
		try {
			await Z("aliases.set", {
				world: Q.world,
				aliases: n
			}), F(a, ""), F(o, ""), await d();
		} catch (t) {
			$(`Could not save ${e}: ${t.message}`);
		}
	}
	Ui(() => {
		l(), d();
	});
	var h = U_(), g = L(h), _ = z(I(g), 2), v = I(_), y = z(I(v), 2);
	at(y);
	var b = z(y, 2), x = (e) => {
		W(e, F_());
	}, S = (e) => {
		W(e, I_());
	};
	K(b, (e) => {
		c ? e(x) : e(S, -1);
	}), j(v);
	var C = z(v, 2), w = I(C), T = z(w, 2), E = (e) => {
		var t = L_();
		H("click", t, u), W(e, t);
	};
	K(T, (e) => {
		c || e(E);
	}), j(C), j(_), j(g);
	var ee = z(g, 2), te = I(ee), D = z(I(te), 2), O = R(D, !0), ne = z(D, 2), re = (e) => {
		var t = R_(), n = R(I(t), !0);
		we(), j(t), B(() => G(n, V(s).length)), W(e, t);
	};
	K(ne, (e) => {
		V(s).length > 0 && e(re);
	}), j(te);
	var ie = z(te, 2), ae = I(ie), oe = (e) => {
		var t = z_(), n = R(t);
		B(() => G(n, `Loading the aliases for ${Q.world ?? ""}.`)), W(e, t);
	}, se = (e) => {
		W(e, B_());
	}, ce = (e) => {
		var t = H_(), n = I(t), r = z(I(n));
		q(r, 21, () => V(s), ([e, t]) => e, (e, t) => {
			var n = /* @__PURE__ */ M(() => m(V(t), 2));
			let r = () => V(n)[0], i = () => V(n)[1];
			var a = V_(), o = I(a), s = R(o, !0), c = z(o), l = R(c, !0), u = R(z(c));
			j(a), B(() => {
				G(s, r()), G(l, i());
			}), H("click", u, () => f(r())), W(e, a);
		}), j(r), j(n), j(t), W(e, t);
	};
	K(ae, (e) => {
		V(i) ? V(s).length === 0 ? e(se, 1) : e(ce, -1) : e(oe);
	});
	var le = z(ae, 2), ue = I(le), de = z(I(ue), 2);
	Ai(de), we(2), j(ue);
	var fe = z(ue, 2), pe = z(I(fe), 2);
	Ai(pe), we(2), j(fe);
	var me = z(fe, 2);
	j(le), j(ie), j(ee), B(() => {
		y.readOnly = c, G(O, Q.world);
	}), Fi(y, () => V(n), (e) => F(n, e)), H("click", w, l), Fi(de, () => V(a), (e) => F(a, e)), Fi(pe, () => V(o), (e) => F(o, e)), H("click", me, p), W(e, h), Ge();
}
wr(["click"]);
//#endregion
//#region src/vendor/svelte-log-viewer/icons.ts
var K_ = {
	ArrowDownToLine: [
		"M12 3v14",
		"m6 11 6 6 6-6",
		"M19 21H5"
	],
	Check: ["M20 6 9 17l-5-5"],
	Copy: ["M8 8h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2Z", "M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"],
	Download: [
		"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4",
		"m7 10 5 5 5-5",
		"M12 15V3"
	],
	FilterX: [
		"M13.5 2h-11l7 9v7l4 2v-9.5",
		"m17 8 5 5",
		"m22 8-5 5"
	],
	Hash: [
		"M4 9h16",
		"M4 15h16",
		"M10 3 8 21",
		"m6 21 2-18",
		"m18 3-2 18",
		"m16 21 2-18"
	],
	ScrollText: [
		"M15 12h-5",
		"M15 8h-5",
		"M15 16h-5",
		"M3 19.4V4.6A2.6 2.6 0 0 1 5.6 2H19a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H5.6A2.6 2.6 0 0 1 3 19.4Z"
	],
	Timer: [
		"M10 2h4",
		"M12 14v-4",
		"M4.93 4.93 3.52 3.52",
		"M19.07 4.93l1.41-1.41",
		"M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z"
	],
	WrapText: [
		"M3 6h18",
		"M3 12h15a3 3 0 0 1 0 6h-4",
		"m14 18-2 2 2 2",
		"M3 18h7"
	]
}, q_ = /* @__PURE__ */ Nr("<path></path>"), J_ = /* @__PURE__ */ Nr("<svg class=\"icon\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"></svg>");
function Y_(e, t) {
	We(t, !0);
	let n = X(t, "size", 3, 24), r = /* @__PURE__ */ M(() => K_[t.name]);
	var i = J_();
	q(i, 21, () => V(r), Yr, (e, t) => {
		var n = q_();
		B(() => Y(n, "d", V(t))), W(e, n);
	}), j(i), B(() => {
		Y(i, "width", n()), Y(i, "height", n());
	}), W(e, i), Ge();
}
//#endregion
//#region src/vendor/svelte-log-viewer/internal/ui/EmptyState.svelte
var X_ = /* @__PURE__ */ U("<div class=\"icon svelte-scibl1\"><!></div>"), Z_ = /* @__PURE__ */ U("<p class=\"description svelte-scibl1\"> </p>"), Q_ = /* @__PURE__ */ U("<div class=\"action svelte-scibl1\"><!></div>"), $_ = /* @__PURE__ */ U("<div><!> <p class=\"title svelte-scibl1\"> </p> <!> <!></div>"), ev = {
	hash: "svelte-scibl1",
	code: ".empty.svelte-scibl1 {display:flex;flex-direction:column;align-items:center;justify-content:center;gap:var(--lv-space-2);padding:var(--lv-space-12) var(--lv-space-6);text-align:center;}.compact.svelte-scibl1 {padding:var(--lv-space-6);}.icon.svelte-scibl1 {display:flex;color:var(--lv-text-muted);margin-bottom:var(--lv-space-1);}.title.svelte-scibl1 {font-size:var(--lv-text-14);font-weight:600;}.description.svelte-scibl1 {color:var(--lv-text-secondary);font-size:var(--lv-text-13);max-width:60ch;}.action.svelte-scibl1 {margin-top:var(--lv-space-2);}"
};
function tv(e, t) {
	si(e, ev);
	let n = X(t, "compact", 3, !1);
	var r = $_();
	let i;
	var a = I(r), o = (e) => {
		var n = X_();
		ai(I(n), () => t.icon), j(n), W(e, n);
	};
	K(a, (e) => {
		t.icon && e(o);
	});
	var s = z(a, 2), c = R(s, !0), l = z(s, 2), u = (e) => {
		var n = Z_(), r = R(n, !0);
		B(() => G(r, t.description)), W(e, n);
	};
	K(l, (e) => {
		t.description && e(u);
	});
	var d = z(l, 2), f = (e) => {
		var n = Q_();
		ai(I(n), () => t.action), j(n), W(e, n);
	};
	K(d, (e) => {
		t.action && e(f);
	}), j(r), B(() => {
		i = J(r, 1, "empty svelte-scibl1", null, i, { compact: n() }), G(c, t.title);
	}), W(e, r);
}
//#endregion
//#region src/vendor/svelte-log-viewer/internal/ui/IconButton.svelte
var nv = /* @__PURE__ */ U("<a><!></a>"), rv = /* @__PURE__ */ U("<button type=\"button\"><!></button>"), iv = {
	hash: "svelte-l2t36s",
	code: ".icon-button.svelte-l2t36s {display:inline-flex;align-items:center;justify-content:center;border:1px solid transparent;border-radius:var(--lv-radius-md);background:transparent;color:var(--lv-text-secondary);cursor:pointer;flex:none;transition:background-color 0.12s ease,\n      color 0.12s ease;}.md.svelte-l2t36s {width:30px;height:30px;}.sm.svelte-l2t36s {width:24px;height:24px;}.icon-button.svelte-l2t36s:hover:not(:disabled):not(.disabled) {background:var(--lv-surface-hover);color:var(--lv-text-primary);}.secondary.svelte-l2t36s {background:var(--lv-surface-raised);border-color:var(--lv-border-strong);}.danger.svelte-l2t36s:hover:not(:disabled):not(.disabled) {background:var(--lv-danger-subtle);color:var(--lv-danger);}.active.svelte-l2t36s {color:var(--lv-accent);}.icon-button.svelte-l2t36s:disabled,\n  .icon-button.disabled.svelte-l2t36s {opacity:0.45;cursor:not-allowed;}\n\n  /*\n    CSS-only tooltip on the data-tip attribute, ported from the host app's\n    global stylesheet so an icon button's tooltip still works standalone.\n  */[data-tip].svelte-l2t36s {position:relative;}[data-tip].svelte-l2t36s::after {content:attr(data-tip);position:absolute;left:50%;bottom:calc(100% + 6px);transform:translateX(-50%);z-index:70;padding:3px var(--lv-space-2);border:1px solid var(--lv-border-strong);border-radius:var(--lv-radius-sm);background:var(--lv-surface-raised);color:var(--lv-text-primary);font-family:var(--lv-font-sans);font-size:var(--lv-text-12);font-weight:400;line-height:1.4;white-space:nowrap;box-shadow:var(--lv-shadow-sm);opacity:0;visibility:hidden;pointer-events:none;transition:opacity 0.12s ease 0.25s,\n      visibility 0s linear 0.25s;}[data-tip].svelte-l2t36s:hover::after,\n  [data-tip].svelte-l2t36s:focus-visible::after {opacity:1;visibility:visible;}[data-tip=\"\"].svelte-l2t36s::after {content:none;}"
};
function av(e, t) {
	We(t, !0), si(e, iv);
	let n = X(t, "variant", 3, "ghost"), r = X(t, "size", 3, "md"), i = X(t, "disabled", 3, !1), a = X(t, "active", 3, !1);
	function o(e) {
		if (i()) {
			e.preventDefault(), e.stopPropagation();
			return;
		}
		t.onclick?.(e);
	}
	var s = Fr(), c = L(s), l = (e) => {
		var s = nv();
		let c;
		ai(I(s), () => t.children), j(s), B(() => {
			c = J(s, 1, `icon-button ${n() ?? ""} ${r() ?? ""}`, "svelte-l2t36s", c, {
				active: a(),
				disabled: i()
			}), Y(s, "href", i() ? void 0 : t.href), Y(s, "target", t.target), Y(s, "download", t.download === !0 ? "" : t.download || void 0), Y(s, "rel", t.target === "_blank" ? "noreferrer" : void 0), Y(s, "aria-label", t.label), Y(s, "aria-disabled", i() ? "true" : void 0), Y(s, "data-tip", t.label);
		}), H("click", s, o), W(e, s);
	}, u = (e) => {
		var s = rv();
		let c;
		ai(I(s), () => t.children), j(s), B(() => {
			c = J(s, 1, `icon-button ${n() ?? ""} ${r() ?? ""}`, "svelte-l2t36s", c, {
				active: a(),
				disabled: i()
			}), Y(s, "aria-label", t.label), Y(s, "aria-disabled", i() ? "true" : void 0), Y(s, "aria-pressed", a() ? "true" : void 0), Y(s, "data-tip", t.label);
		}), H("click", s, o), W(e, s);
	};
	K(c, (e) => {
		t.href ? e(l) : e(u, -1);
	}), W(e, s), Ge();
}
wr(["click"]);
//#endregion
//#region src/vendor/svelte-log-viewer/internal/ui/Kbd.svelte
var ov = /* @__PURE__ */ U("<kbd class=\"svelte-13m1ld8\"><!></kbd>"), sv = {
	hash: "svelte-13m1ld8",
	code: "kbd.svelte-13m1ld8 {display:inline-block;min-width:18px;padding:1px var(--lv-space-1);border:1px solid var(--lv-border-strong);border-bottom-width:2px;border-radius:var(--lv-radius-sm);background:var(--lv-surface-raised);color:var(--lv-text-secondary);font-size:11px;line-height:16px;text-align:center;}"
};
function cv(e, t) {
	si(e, sv);
	var n = ov();
	ai(I(n), () => t.children), j(n), W(e, n);
}
//#endregion
//#region src/vendor/svelte-log-viewer/internal/ui/ProgressBar.svelte
var lv = /* @__PURE__ */ U("<div role=\"progressbar\"><div></div></div>"), uv = {
	hash: "svelte-1pv92bf",
	code: ".track.svelte-1pv92bf {width:100%;height:var(--bar-height);border-radius:999px;background:var(--lv-border);overflow:hidden;}.fill.svelte-1pv92bf {height:100%;border-radius:999px;background:currentColor;transition:width 0.2s ease;}.neutral.svelte-1pv92bf {color:var(--lv-text-muted);}.accent.svelte-1pv92bf {color:var(--lv-accent);}.success.svelte-1pv92bf {color:var(--lv-success);}.warning.svelte-1pv92bf {color:var(--lv-warning);}.danger.svelte-1pv92bf {color:var(--lv-danger);}.info.svelte-1pv92bf {color:var(--lv-info);}.indeterminate.svelte-1pv92bf {width:35%;\n    animation: svelte-1pv92bf-sweep 1.2s ease-in-out infinite;}\n\n  @keyframes svelte-1pv92bf-sweep {\n    0% {\n      transform: translateX(-100%);\n    }\n    100% {\n      transform: translateX(340%);\n    }\n  }\n\n  @media (prefers-reduced-motion: reduce) {.indeterminate.svelte-1pv92bf {\n      animation: none;width:100%;opacity:0.4;}\n  }"
};
function dv(e, t) {
	si(e, uv);
	let n = X(t, "value", 3, 0), r = X(t, "tone", 3, "accent"), i = X(t, "indeterminate", 3, !1), a = X(t, "height", 3, 4), o = /* @__PURE__ */ M(() => Math.min(1, Math.max(0, Number.isFinite(n()) ? n() : 0)));
	var s = lv(), c = I(s);
	let l;
	j(s), B((e) => {
		J(s, 1, `track ${r() ?? ""}`, "svelte-1pv92bf"), vi(s, `--bar-height: ${a() ?? ""}px`), Y(s, "aria-label", t.label), Y(s, "aria-valuemin", i() ? void 0 : 0), Y(s, "aria-valuemax", i() ? void 0 : 100), Y(s, "aria-valuenow", e), l = J(c, 1, "fill svelte-1pv92bf", null, l, { indeterminate: i() }), vi(c, i() ? "" : `width: ${V(o) * 100}%`);
	}, [() => i() ? void 0 : Math.round(V(o) * 100)]), W(e, s);
}
//#endregion
//#region src/vendor/svelte-log-viewer/internal/ui/Select.svelte
var fv = /* @__PURE__ */ U("<option class=\"svelte-df1zcf\"> </option>"), pv = /* @__PURE__ */ U("<select></select>"), mv = {
	hash: "svelte-df1zcf",
	code: ".select.svelte-df1zcf {width:100%;height:30px;padding:0 var(--lv-space-6) 0 var(--lv-space-2);border:1px solid var(--lv-border-strong);border-radius:var(--lv-radius-md);background:var(--lv-surface-page);color:var(--lv-text-primary);font-size:var(--lv-text-13);appearance:none;background-image:linear-gradient(45deg, transparent 50%, currentColor 50%),\n      linear-gradient(135deg, currentColor 50%, transparent 50%);background-position:calc(100% - 14px) 13px,\n      calc(100% - 9px) 13px;background-size:5px 5px,\n      5px 5px;background-repeat:no-repeat;cursor:pointer;}.select.svelte-df1zcf:hover:not(:disabled) {border-color:var(--lv-text-muted);}.select.svelte-df1zcf:disabled {opacity:0.55;cursor:not-allowed;}.select.svelte-df1zcf option:where(.svelte-df1zcf):disabled {color:var(--lv-text-muted);}.invalid.svelte-df1zcf {border-color:var(--lv-danger);}"
};
function hv(e, t) {
	We(t, !0), si(e, mv);
	let n = X(t, "value", 15, ""), r = X(t, "disabled", 3, !1), i = X(t, "invalid", 3, !1);
	function a(e) {
		t.onchange?.(e.currentTarget.value);
	}
	function o(e) {
		return e.suffix ? `${e.label} · ${e.suffix}` : e.label;
	}
	var s = pv();
	let c;
	q(s, 21, () => t.options, (e) => e.value, (e, t) => {
		var n = fv(), r = R(n, !0), i = {};
		B((e) => {
			n.disabled = V(t).disabled, G(r, e), i !== (i = V(t).value) && (n.value = (n.__value = i) ?? "");
		}, [() => o(V(t))]), W(e, n);
	}), j(s), Si(s), B(() => {
		c = J(s, 1, "select svelte-df1zcf", null, c, { invalid: i() }), Y(s, "id", t.id), s.disabled = r(), Y(s, "aria-label", t.ariaLabel), Y(s, "aria-describedby", t.describedBy), Y(s, "aria-invalid", i() ? "true" : void 0);
	}), H("change", s, a), Ci(s, n), W(e, s), Ge();
}
wr(["change"]);
//#endregion
//#region src/vendor/svelte-log-viewer/internal/ui/Switch.svelte
var gv = /* @__PURE__ */ U("<button type=\"button\" class=\"label svelte-x65wyv\" tabindex=\"-1\"> </button>"), _v = /* @__PURE__ */ U("<div><button type=\"button\" role=\"switch\"><span class=\"thumb svelte-x65wyv\"></span></button> <!></div>"), vv = {
	hash: "svelte-x65wyv",
	code: ".switch-row.svelte-x65wyv {display:inline-flex;align-items:center;gap:var(--lv-space-2);}.switch-row.disabled.svelte-x65wyv {opacity:0.55;}.track.svelte-x65wyv {position:relative;width:30px;height:18px;\n    /* The host app's global `button` rule sets min-height: var(--control-height)\n       (2rem), which otherwise stretches this pill to a near-circle. */min-height:0;padding:0;border:1px solid var(--lv-border-strong);border-radius:999px;background:var(--lv-surface-raised);cursor:pointer;flex:none;transition:background-color 0.15s ease;}.track.on.svelte-x65wyv {background:var(--lv-accent);border-color:var(--lv-accent);}.track.svelte-x65wyv:disabled {cursor:not-allowed;}.thumb.svelte-x65wyv {position:absolute;top:2px;left:2px;width:12px;height:12px;border-radius:50%;background:var(--lv-text-secondary);transition:transform 0.15s ease;}.track.on.svelte-x65wyv .thumb:where(.svelte-x65wyv) {background:var(--lv-on-accent);transform:translateX(12px);}.label.svelte-x65wyv {border:0;background:none;padding:0;font-size:var(--lv-text-13);color:var(--lv-text-primary);cursor:pointer;}"
};
function yv(e, t) {
	We(t, !0), si(e, vv);
	let n = X(t, "checked", 15, !1), r = X(t, "disabled", 3, !1);
	function i() {
		r() || (n(!n()), t.onchange?.(n()));
	}
	var a = _v();
	let o;
	var s = I(a);
	let c;
	var l = z(s, 2), u = (e) => {
		var n = gv(), a = R(n, !0);
		B(() => {
			n.disabled = r(), G(a, t.label);
		}), H("click", n, i), W(e, n);
	};
	K(l, (e) => {
		t.label && e(u);
	}), j(a), B(() => {
		o = J(a, 1, "switch-row svelte-x65wyv", null, o, { disabled: r() }), Y(s, "id", t.id), c = J(s, 1, "track svelte-x65wyv", null, c, { on: n() }), Y(s, "aria-checked", n()), Y(s, "aria-label", t.ariaLabel ?? t.label), s.disabled = r();
	}), H("click", s, i), W(e, a), Ge();
}
wr(["click"]);
//#endregion
//#region src/vendor/svelte-log-viewer/internal/ui/TextField.svelte
var bv = /* @__PURE__ */ U("<input/>"), xv = {
	hash: "svelte-qjk1z6",
	code: ".input.svelte-qjk1z6 {width:100%;height:30px;padding:0 var(--lv-space-2);border:1px solid var(--lv-border-strong);border-radius:var(--lv-radius-md);background:var(--lv-surface-page);color:var(--lv-text-primary);font-size:var(--lv-text-13);}.input.svelte-qjk1z6::placeholder {color:var(--lv-text-muted);}.input.svelte-qjk1z6:hover:not(:disabled) {border-color:var(--lv-text-muted);}.input.svelte-qjk1z6:disabled {opacity:0.55;cursor:not-allowed;}.mono.svelte-qjk1z6 {font-family:var(--lv-font-mono);font-size:var(--lv-text-12);}.invalid.svelte-qjk1z6 {border-color:var(--lv-danger);}"
};
function Sv(e, t) {
	We(t, !0), si(e, xv);
	let n = X(t, "value", 15, ""), r = X(t, "type", 3, "text"), i = X(t, "disabled", 3, !1), a = X(t, "readonly", 3, !1), o = X(t, "invalid", 3, !1), s = X(t, "mono", 3, !1), c = X(t, "autocomplete", 3, "off"), l = X(t, "spellcheck", 3, !1), u = X(t, "autofocus", 3, !1), d = X(t, "element", 15, null);
	Ui(() => {
		u() && d()?.focus();
	});
	var f = bv();
	Ai(f);
	let p;
	Hi(f, (e) => d(e), () => d()), B(() => {
		p = J(f, 1, "input svelte-qjk1z6", null, p, {
			mono: s(),
			invalid: o()
		}), Y(f, "id", t.id), Y(f, "type", r()), Y(f, "placeholder", t.placeholder), f.disabled = i(), f.readOnly = a(), Y(f, "autocomplete", c()), Y(f, "spellcheck", l()), Y(f, "aria-label", t.ariaLabel), Y(f, "aria-describedby", t.describedBy), Y(f, "aria-invalid", o() ? "true" : void 0);
	}), H("input", f, function(...e) {
		t.oninput?.apply(this, e);
	}), H("change", f, function(...e) {
		t.onchange?.apply(this, e);
	}), H("keydown", f, function(...e) {
		t.onkeydown?.apply(this, e);
	}), Fi(f, n), W(e, f), Ge();
}
wr([
	"input",
	"change",
	"keydown"
]);
//#endregion
//#region src/vendor/svelte-log-viewer/internal/format.ts
var Cv = new Intl.NumberFormat("en-US");
function wv(e) {
	return Cv.format(e);
}
//#endregion
//#region src/vendor/svelte-log-viewer/lines.ts
var Tv = "$ ", Ev = /^(PASS|FAIL)(\b|$)/;
function Dv(e) {
	if (e.startsWith(Tv)) return "command";
	let t = Ev.exec(e);
	return t === null ? "plain" : t[1] === "PASS" ? "pass" : "fail";
}
function Ov(e) {
	let t = Dv(e.text);
	return t === "plain" ? e.stream === "stderr" ? "stderr" : e.stream === "system" ? "system" : "plain" : t;
}
function kv(e) {
	if (e === "") return "";
	let t = new Date(e);
	if (Number.isNaN(t.getTime())) return "--:--:--.---";
	let n = (e, t = 2) => String(e).padStart(t, "0");
	return `${n(t.getHours())}:${n(t.getMinutes())}:${n(t.getSeconds())}.${n(t.getMilliseconds(), 3)}`;
}
function Av(e) {
	let t = e.slice(e.lastIndexOf("-") + 1);
	return t.length > 0 ? t : e;
}
function jv(e, t, n) {
	return t !== "all" && e.stream !== t ? !1 : n.length === 0 || e.text.toLowerCase().includes(n);
}
function Mv(e, t, n) {
	let r = n.trim().toLowerCase();
	return t === "all" && r.length === 0 ? e : e.filter((e) => jv(e, t, r));
}
function Nv(e, t) {
	if (t <= 0 || e.length <= t) return [e];
	let n = [];
	for (let r = 0; r < e.length; r += t) n.push(e.slice(r, r + t));
	return n;
}
function Pv(e) {
	let t = 0;
	for (let n of e) n.text.length > t && (t = n.text.length);
	return t;
}
function Fv(e, t) {
	return e.map((e) => {
		let n = [];
		return t.seq && n.push(String(e.seq).padStart(6, " ")), t.timestamps && n.push(kv(e.ts)), n.push(e.text), n.join(" ");
	}).join("\n");
}
var Iv = {
	start: 0,
	end: 0,
	offsetTop: 0,
	totalHeight: 0
};
function Lv(e, t, n) {
	return !Number.isFinite(e) || e < t ? t : e > n ? n : e;
}
function Rv(e) {
	let t = Math.max(1, Math.floor(e.rowHeight)), n = Math.max(0, Math.floor(e.count));
	if (n === 0) return Iv;
	let r = Math.max(0, Math.floor(e.overscan ?? 12)), i = Math.max(0, e.viewportHeight), a = n * t, o = Lv(e.scrollTop, 0, Math.max(0, a - i)), s = Math.floor(o / t), c = Math.ceil(i / t) + 1, l = Math.max(0, s - r);
	return {
		start: l,
		end: Math.min(n, s + c + r),
		offsetTop: l * t,
		totalHeight: a
	};
}
function zv(e, t) {
	return !Number.isFinite(t) || t <= 0 ? 1 : Math.max(1, Math.ceil(e / t));
}
function Bv(e, t, n) {
	let r = Math.max(1, Math.floor(n)), i = new Int32Array(e.length + 1), a = 0;
	for (let n = 0; n < e.length; n += 1) i[n] = a, a += zv(e[n], t) * r;
	return i[e.length] = a, i;
}
function Vv(e, t) {
	let n = e.length - 1;
	if (n <= 0) return 0;
	let r = 0, i = n - 1;
	for (; r < i;) {
		let n = r + i + 1 >> 1;
		e[n] <= t ? r = n : i = n - 1;
	}
	return r;
}
function Hv(e) {
	let t = e.offsets.length - 1;
	if (t <= 0) return Iv;
	let n = Math.max(0, Math.floor(e.overscan ?? 12)), r = Math.max(0, e.viewportHeight), i = e.offsets[t], a = Lv(e.scrollTop, 0, Math.max(0, i - r)), o = Vv(e.offsets, a), s = Vv(e.offsets, a + r), c = Math.max(0, o - n);
	return {
		start: c,
		end: Math.min(t, s + 1 + n),
		offsetTop: e.offsets[c],
		totalHeight: i
	};
}
//#endregion
//#region src/vendor/svelte-log-viewer/labels.ts
var Uv = {
	follow: "Follow",
	followAria: "Follow new lines",
	streamAria: "Stream",
	allStreams: "All streams",
	filterPlaceholder: "Filter lines",
	clearFilter: "Clear filter",
	lines: "lines",
	wrapOn: "Wrap long lines",
	wrapOff: "Stop wrapping lines",
	timestampsOn: "Show timestamps",
	timestampsOff: "Hide timestamps",
	lineNumbersOn: "Show line numbers",
	lineNumbersOff: "Hide line numbers",
	copy: "Copy visible lines",
	copied: "Copied",
	download: "Download the full log",
	loadingHistory: "Loading history…",
	cappedNotice: "Older lines dropped from memory. The download has the whole log.",
	noMatchTitle: "No line matches the filter",
	noMatchDescription: (e) => `${wv(e)} lines are buffered. Clear the filter to see them.`,
	jumpToLatest: "Jump to latest",
	following: "Following"
}, Wv = /* @__PURE__ */ U("<div class=\"filters svelte-18qi5sk\"><!></div>"), Gv = /* @__PURE__ */ U("<span class=\"matched svelte-18qi5sk\"> </span> <!>", 1), Kv = /* @__PURE__ */ U("<span class=\"matched svelte-18qi5sk\"> </span>"), qv = /* @__PURE__ */ U("<div class=\"extra svelte-18qi5sk\"><!></div>"), Jv = /* @__PURE__ */ U("<div class=\"notice svelte-18qi5sk\"><!> <span> </span></div>"), Yv = /* @__PURE__ */ U("<div class=\"notice static svelte-18qi5sk\"><span> </span></div>"), Xv = /* @__PURE__ */ U("<div class=\"blank svelte-18qi5sk\"><!></div>"), Zv = /* @__PURE__ */ U("<span class=\"seq svelte-18qi5sk\"> </span>"), Qv = /* @__PURE__ */ U("<span class=\"time svelte-18qi5sk\"> </span>"), $v = /* @__PURE__ */ U("<span class=\"source svelte-18qi5sk\"> </span>"), ey = /* @__PURE__ */ U("<span class=\"chunk svelte-18qi5sk\"> </span>"), ty = /* @__PURE__ */ U("<div><!> <!> <!> <span class=\"text svelte-18qi5sk\"><!></span></div>"), ny = /* @__PURE__ */ U("<div class=\"canvas svelte-18qi5sk\"><div class=\"slice svelte-18qi5sk\"></div></div>"), ry = /* @__PURE__ */ U("<button class=\"jump svelte-18qi5sk\" type=\"button\"><!> </button>"), iy = /* @__PURE__ */ U("<span class=\"tailing svelte-18qi5sk\"> </span>"), ay = /* @__PURE__ */ U("<div class=\"log-viewer svelte-18qi5sk\"><div class=\"toolbar svelte-18qi5sk\"><!> <div class=\"stream svelte-18qi5sk\"><!></div> <!> <div class=\"filter svelte-18qi5sk\"><!></div> <!> <div class=\"spacer svelte-18qi5sk\"></div> <div class=\"toggles svelte-18qi5sk\"><!> <!> <!> <!> <!></div> <!></div> <!> <div class=\"viewport svelte-18qi5sk\"><!> <span class=\"ruler svelte-18qi5sk\" aria-hidden=\"true\">0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000</span></div> <div class=\"footer svelte-18qi5sk\"><span class=\"hint svelte-18qi5sk\"><!> latest <!> top <!> filter</span> <!></div></div>"), oy = {
	hash: "svelte-18qi5sk",
	code: "\n  /*\n    No overflow clipping here: the toolbar tooltips open above the box and a\n    clip would cut them off. The toolbar and footer round their own corners.\n  */.log-viewer.svelte-18qi5sk {\n    /*\n      Design tokens. Each falls back to the host's own token (--border etc.),\n      then to the dark theme default, so the component renders with no host\n      CSS at all. Every rule below reads --lv-*; override either level.\n    */--lv-surface-page: var(--surface-page, #0d0f13);--lv-surface-panel: var(--surface-panel, #14171d);--lv-surface-raised: var(--surface-raised, #1b1f27);--lv-surface-hover: var(--surface-hover, #212632);--lv-border: var(--border, #262b35);--lv-border-strong: var(--border-strong, #363d4a);--lv-text-primary: var(--text-primary, #e6e9ef);--lv-text-secondary: var(--text-secondary, #a3acbd);--lv-text-muted: var(--text-muted, #6f7889);--lv-accent: var(--accent, #4c8dff);--lv-accent-subtle: var(--accent-subtle, #17243d);--lv-accent-text: var(--accent-text, #8fb8ff);--lv-on-accent: var(--on-accent, #0b1220);--lv-success: var(--success, #3fb950);--lv-warning: var(--warning, #d29922);--lv-danger: var(--danger, #f4574c);--lv-danger-subtle: var(--danger-subtle, #2d1516);--lv-info: var(--info, #58a6ff);--lv-radius-sm: var(--radius-sm, 4px);--lv-radius-md: var(--radius-md, 6px);--lv-radius-lg: var(--radius-lg, 8px);--lv-space-1: var(--space-1, 4px);--lv-space-2: var(--space-2, 8px);--lv-space-3: var(--space-3, 12px);--lv-space-6: var(--space-6, 24px);--lv-space-12: var(--space-12, 48px);--lv-font-sans: var(--font-sans, Inter, system-ui, -apple-system, \"Segoe UI\", sans-serif);--lv-font-mono: var(--font-mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);--lv-text-12: var(--text-12, 12px);--lv-text-13: var(--text-13, 13px);--lv-text-14: var(--text-14, 14px);--lv-shadow-sm: var(--shadow-sm, 0 1px 2px rgb(0 0 0 / 0.3));display:flex;flex-direction:column;border:1px solid var(--lv-border);border-radius:var(--lv-radius-lg);background:var(--lv-surface-page);}.toolbar.svelte-18qi5sk {display:flex;align-items:center;gap:var(--lv-space-2);padding:var(--lv-space-2) var(--lv-space-3);border-bottom:1px solid var(--lv-border);border-radius:calc(var(--lv-radius-lg) - 1px) calc(var(--lv-radius-lg) - 1px) 0 0;background:var(--lv-surface-panel);flex-wrap:wrap;}.stream.svelte-18qi5sk {width:132px;flex:none;}.filters.svelte-18qi5sk {display:flex;align-items:center;flex-wrap:wrap;gap:var(--lv-space-2);flex:none;}.filter.svelte-18qi5sk {width:220px;flex:none;}.matched.svelte-18qi5sk {color:var(--lv-text-secondary);font-size:var(--lv-text-12);font-variant-numeric:tabular-nums;white-space:nowrap;}.spacer.svelte-18qi5sk {flex:1;min-width:var(--lv-space-2);}.toggles.svelte-18qi5sk,\n  .extra.svelte-18qi5sk {display:flex;align-items:center;gap:var(--lv-space-1);flex:none;}.extra.svelte-18qi5sk {gap:var(--lv-space-2);padding-left:var(--lv-space-2);border-left:1px solid var(--lv-border);}.notice.svelte-18qi5sk {display:flex;flex-direction:column;gap:var(--lv-space-1);padding:var(--lv-space-2) var(--lv-space-3);border-bottom:1px solid var(--lv-border);background:var(--lv-surface-panel);color:var(--lv-text-secondary);font-size:var(--lv-text-12);}.notice.static.svelte-18qi5sk {color:var(--lv-warning);}.viewport.svelte-18qi5sk {position:relative;overflow:auto;overflow-anchor:none;contain:layout paint;font-family:var(--lv-font-mono);font-size:var(--lv-text-12);line-height:20px;}.canvas.svelte-18qi5sk {position:relative;width:100%;}.slice.svelte-18qi5sk {position:absolute;top:0;left:0;width:100%;will-change:transform;}.row.svelte-18qi5sk {display:flex;align-items:flex-start;gap:var(--lv-space-2);height:20px;padding:0 var(--lv-space-3) 0 var(--lv-space-2);border-left:2px solid transparent;white-space:pre;}.row.wrapped.svelte-18qi5sk {height:auto;}.row.svelte-18qi5sk:hover {background:var(--lv-surface-hover);}.seq.svelte-18qi5sk,\n  .time.svelte-18qi5sk,\n  .source.svelte-18qi5sk {flex:none;color:var(--lv-text-muted);text-align:right;user-select:none;font-variant-numeric:tabular-nums;overflow:hidden;}.time.svelte-18qi5sk,\n  .source.svelte-18qi5sk {text-align:left;}.source.svelte-18qi5sk {display:flex;gap:var(--lv-space-1);white-space:nowrap;}.text.svelte-18qi5sk {flex:1;min-width:0;color:var(--lv-text-primary);}.chunk.svelte-18qi5sk {display:block;height:20px;}\n\n  /* Stream and verdict tints. The left bar is the stream marker. */.row.stderr.svelte-18qi5sk {border-left-color:var(--lv-warning);}.row.stderr.svelte-18qi5sk .text:where(.svelte-18qi5sk) {color:var(--lv-warning);}.row.system.svelte-18qi5sk .text:where(.svelte-18qi5sk) {color:var(--lv-text-muted);font-style:italic;}.row.command.svelte-18qi5sk {border-left-color:var(--lv-accent);background:var(--lv-accent-subtle);}.row.command.svelte-18qi5sk .text:where(.svelte-18qi5sk) {color:var(--lv-accent-text);}.row.pass.svelte-18qi5sk {border-left-color:var(--lv-success);}.row.pass.svelte-18qi5sk .text:where(.svelte-18qi5sk) {color:var(--lv-success);}.row.fail.svelte-18qi5sk {border-left-color:var(--lv-danger);}.row.fail.svelte-18qi5sk .text:where(.svelte-18qi5sk) {color:var(--lv-danger);}.blank.svelte-18qi5sk {display:flex;align-items:center;justify-content:center;height:100%;min-height:160px;\n    /* The viewport is monospace for the rows; the empty state is prose. */font-family:var(--lv-font-sans);font-size:var(--lv-text-14);line-height:1.5;}\n\n  /* Off screen 100 character strip, measured to get the real character width. */.ruler.svelte-18qi5sk {position:absolute;top:0;left:0;visibility:hidden;pointer-events:none;white-space:pre;}.footer.svelte-18qi5sk {display:flex;align-items:center;justify-content:space-between;gap:var(--lv-space-3);padding:var(--lv-space-1) var(--lv-space-3);border-top:1px solid var(--lv-border);border-radius:0 0 calc(var(--lv-radius-lg) - 1px) calc(var(--lv-radius-lg) - 1px);background:var(--lv-surface-panel);min-height:28px;}.hint.svelte-18qi5sk {display:flex;align-items:center;gap:var(--lv-space-1);color:var(--lv-text-muted);font-size:var(--lv-text-12);}.tailing.svelte-18qi5sk {color:var(--lv-accent-text);font-size:var(--lv-text-12);}.jump.svelte-18qi5sk {display:inline-flex;align-items:center;gap:var(--lv-space-1);height:22px;padding:0 var(--lv-space-2);border:1px solid var(--lv-accent);border-radius:999px;background:var(--lv-accent-subtle);color:var(--lv-accent-text);font-size:var(--lv-text-12);cursor:pointer;}.jump.svelte-18qi5sk:hover {background:var(--lv-accent);color:var(--lv-on-accent);}\n\n  @media (max-width: 899px) {.filter.svelte-18qi5sk {width:160px;}.hint.svelte-18qi5sk {display:none;}\n  }"
};
function sy(e, t) {
	let n = Ir();
	We(t, !0), si(e, oy);
	let r = X(t, "follow", 15, !0), i = X(t, "showSource", 3, !1), a = X(t, "paused", 3, !1), o = X(t, "height", 3, "min(64vh, 720px)"), s = X(t, "fill", 3, !1), c = X(t, "loading", 3, !1), l = X(t, "capped", 3, !1), u = X(t, "emptyTitle", 3, "No output yet"), d = X(t, "emptyDescription", 3, "Lines appear here as soon as the source writes them."), f = /* @__PURE__ */ M(() => ({
		...Uv,
		...t.labels
	})), p = /* @__PURE__ */ M(() => [
		{
			value: "all",
			label: V(f).allStreams
		},
		{
			value: "stdout",
			label: "stdout"
		},
		{
			value: "stderr",
			label: "stderr"
		},
		{
			value: "system",
			label: "system"
		}
	]), m = /* @__PURE__ */ P(null), h = /* @__PURE__ */ P(null), g = /* @__PURE__ */ P("all"), _ = /* @__PURE__ */ P(""), v = /* @__PURE__ */ P(!1), y = /* @__PURE__ */ P(!0), b = /* @__PURE__ */ P(!0), x = /* @__PURE__ */ P(!1), S = /* @__PURE__ */ P(0), C = /* @__PURE__ */ P(0), w = /* @__PURE__ */ P(0), T = /* @__PURE__ */ P(7.2), E = /* @__PURE__ */ P(null), ee = null, te = /* @__PURE__ */ M(() => V(g)), D = /* @__PURE__ */ M(() => a() && V(E) !== null ? V(E) : t.lines), O = /* @__PURE__ */ M(() => Mv(V(D), V(te), V(_))), ne = /* @__PURE__ */ M(() => V(te) !== "all" || V(_).trim().length > 0), re = /* @__PURE__ */ M(() => Math.max(3, String(V(O).length > 0 ? V(O)[V(O).length - 1].seq : 0).length)), ie = /* @__PURE__ */ M(() => V(b) ? Math.ceil(V(re) * V(T)) + 14 : 0), ae = /* @__PURE__ */ M(() => V(y) ? Math.ceil(12 * V(T)) + 12 : 0), oe = /* @__PURE__ */ M(() => i() ? Math.ceil(18 * V(T)) + 12 : 0), se = /* @__PURE__ */ M(() => Math.max(0, V(w) - V(ie) - V(ae) - V(oe) - 28)), ce = /* @__PURE__ */ M(() => Math.max(20, Math.floor(V(se) / V(T)) - 1)), le = /* @__PURE__ */ M(() => {
		if (!V(v) || V(O).length === 0) return null;
		let e = new Int32Array(V(O).length);
		for (let t = 0; t < V(O).length; t += 1) e[t] = V(O)[t].text.length;
		return Bv(e, V(ce), 20);
	}), ue = /* @__PURE__ */ M(() => V(le) === null ? V(O).length * 20 : V(le)[V(le).length - 1]), de = /* @__PURE__ */ M(() => V(le) === null ? Rv({
		scrollTop: V(S),
		viewportHeight: V(C),
		rowHeight: 20,
		count: V(O).length,
		overscan: 12
	}) : Hv({
		scrollTop: V(S),
		viewportHeight: V(C),
		offsets: V(le),
		overscan: 12
	})), fe = /* @__PURE__ */ M(() => V(O).slice(V(de).start, V(de).end)), pe = /* @__PURE__ */ M(() => V(v) ? 0 : V(ie) + V(ae) + V(oe) + 28 + Math.ceil((Pv(V(O)) + 2) * V(T)));
	yn(() => {
		F(E, a() ? mr(() => t.lines) : null, !0);
	}), yn(() => {
		if (V(h) === null) return;
		let e = V(h).getBoundingClientRect().width / 100;
		e > 0 && F(T, e);
	}), yn(() => {
		let e = V(m);
		if (e === null) return;
		let t = new ResizeObserver(() => {
			F(C, e.clientHeight, !0), F(w, e.clientWidth, !0);
		});
		return t.observe(e), F(C, e.clientHeight, !0), F(w, e.clientWidth, !0), () => t.disconnect();
	}), yn(() => {
		V(O).length, V(ue), !a() && r() && V(m) !== null && (V(m).scrollTop = V(m).scrollHeight, F(S, V(m).scrollTop, !0));
	});
	function me() {
		if (V(m) === null) return;
		F(S, V(m).scrollTop, !0);
		let e = V(m).scrollHeight - V(m).scrollTop - V(m).clientHeight <= 4;
		r() !== e && r(e);
	}
	function he() {
		r(!0), V(m) !== null && (V(m).scrollTop = V(m).scrollHeight, F(S, V(m).scrollTop, !0));
	}
	function ge() {
		r(!1), V(m) !== null && (V(m).scrollTop = 0, F(S, 0));
	}
	function _e() {
		F(g, "all"), F(_, "");
	}
	async function ve() {
		try {
			await navigator.clipboard.writeText(Fv(V(O), {
				timestamps: V(y),
				seq: V(b)
			})), F(x, !0), ee !== null && clearTimeout(ee), ee = setTimeout(() => F(x, !1), 1500);
		} catch {
			F(x, !1);
		}
	}
	function ye(e) {
		return e instanceof HTMLElement ? e.isContentEditable ? !0 : [
			"INPUT",
			"TEXTAREA",
			"SELECT"
		].includes(e.tagName) : !1;
	}
	function be(e) {
		if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
		let t = ye(e.target);
		if (e.key === "/" && !t) {
			e.preventDefault();
			let t = document.getElementById(n);
			t instanceof HTMLInputElement && (t.focus(), t.select());
			return;
		}
		if (e.key === "Escape" && t && V(ne)) {
			_e();
			return;
		}
		t || (e.key === "End" ? (e.preventDefault(), he()) : e.key === "Home" && (e.preventDefault(), ge()));
	}
	var k = ay();
	Cr("keydown", $t, be);
	var xe = I(k), A = I(xe);
	yv(A, {
		get label() {
			return V(f).follow;
		},
		get ariaLabel() {
			return V(f).followAria;
		},
		get checked() {
			return r();
		},
		set checked(e) {
			r(e);
		}
	});
	var Se = z(A, 2);
	hv(I(Se), {
		get options() {
			return V(p);
		},
		get ariaLabel() {
			return V(f).streamAria;
		},
		get value() {
			return V(g);
		},
		set value(e) {
			F(g, e, !0);
		}
	}), j(Se);
	var Ce = z(Se, 2), Te = (e) => {
		var n = Wv();
		ai(I(n), () => t.filters), j(n), W(e, n);
	};
	K(Ce, (e) => {
		t.filters && e(Te);
	});
	var Ee = z(Ce, 2);
	Sv(I(Ee), {
		get id() {
			return n;
		},
		type: "search",
		get placeholder() {
			return V(f).filterPlaceholder;
		},
		get ariaLabel() {
			return V(f).filterPlaceholder;
		},
		mono: !0,
		get value() {
			return V(_);
		},
		set value(e) {
			F(_, e, !0);
		}
	}), j(Ee);
	var De = z(Ee, 2), Oe = (e) => {
		var t = Gv(), n = L(t), r = R(n);
		av(z(n, 2), {
			size: "sm",
			get label() {
				return V(f).clearFilter;
			},
			onclick: _e,
			children: (e, t) => {
				Y_(e, {
					name: "FilterX",
					size: 13
				});
			},
			$$slots: { default: !0 }
		}), B((e, t) => G(r, `${e ?? ""} of ${t ?? ""}`), [() => wv(V(O).length), () => wv(V(D).length)]), W(e, t);
	}, ke = (e) => {
		var t = Kv(), n = R(t);
		B((e) => G(n, `${e ?? ""} ${V(f).lines ?? ""}`), [() => wv(V(O).length)]), W(e, t);
	};
	K(De, (e) => {
		V(ne) ? e(Oe) : e(ke, -1);
	});
	var Ae = z(De, 4), je = I(Ae);
	{
		let e = /* @__PURE__ */ M(() => V(v) ? V(f).wrapOff : V(f).wrapOn);
		av(je, {
			size: "sm",
			get label() {
				return V(e);
			},
			get active() {
				return V(v);
			},
			onclick: () => F(v, !V(v)),
			children: (e, t) => {
				Y_(e, {
					name: "WrapText",
					size: 13
				});
			},
			$$slots: { default: !0 }
		});
	}
	var Me = z(je, 2);
	{
		let e = /* @__PURE__ */ M(() => V(y) ? V(f).timestampsOff : V(f).timestampsOn);
		av(Me, {
			size: "sm",
			get label() {
				return V(e);
			},
			get active() {
				return V(y);
			},
			onclick: () => F(y, !V(y)),
			children: (e, t) => {
				Y_(e, {
					name: "Timer",
					size: 13
				});
			},
			$$slots: { default: !0 }
		});
	}
	var Ne = z(Me, 2);
	{
		let e = /* @__PURE__ */ M(() => V(b) ? V(f).lineNumbersOff : V(f).lineNumbersOn);
		av(Ne, {
			size: "sm",
			get label() {
				return V(e);
			},
			get active() {
				return V(b);
			},
			onclick: () => F(b, !V(b)),
			children: (e, t) => {
				Y_(e, {
					name: "Hash",
					size: 13
				});
			},
			$$slots: { default: !0 }
		});
	}
	var Pe = z(Ne, 2);
	{
		let e = /* @__PURE__ */ M(() => V(x) ? V(f).copied : V(f).copy);
		av(Pe, {
			size: "sm",
			get label() {
				return V(e);
			},
			onclick: ve,
			children: (e, t) => {
				var n = Fr(), r = L(n), i = (e) => {
					Y_(e, {
						name: "Check",
						size: 13
					});
				}, a = (e) => {
					Y_(e, {
						name: "Copy",
						size: 13
					});
				};
				K(r, (e) => {
					V(x) ? e(i) : e(a, -1);
				}), W(e, n);
			},
			$$slots: { default: !0 }
		});
	}
	var Fe = z(Pe, 2), Ie = (e) => {
		av(e, {
			size: "sm",
			get label() {
				return V(f).download;
			},
			get href() {
				return t.downloadUrl;
			},
			download: !0,
			children: (e, t) => {
				Y_(e, {
					name: "Download",
					size: 13
				});
			},
			$$slots: { default: !0 }
		});
	};
	K(Fe, (e) => {
		t.downloadUrl && e(Ie);
	}), j(Ae);
	var Le = z(Ae, 2), Re = (e) => {
		var n = qv();
		ai(I(n), () => t.actions), j(n), W(e, n);
	};
	K(Le, (e) => {
		t.actions && e(Re);
	}), j(xe);
	var ze = z(xe, 2), Be = (e) => {
		var t = Jv(), n = I(t);
		dv(n, {
			indeterminate: !0,
			get label() {
				return V(f).loadingHistory;
			},
			height: 2
		});
		var r = R(z(n, 2), !0);
		j(t), B(() => G(r, V(f).loadingHistory)), W(e, t);
	}, Ve = (e) => {
		var t = Yv(), n = R(I(t), !0);
		j(t), B(() => G(n, V(f).cappedNotice)), W(e, t);
	};
	K(ze, (e) => {
		c() ? e(Be) : l() && e(Ve, 1);
	});
	var He = z(ze, 2), Ue = I(He), Ke = (e) => {
		var t = Xv(), n = I(t), r = (e) => {
			tv(e, {
				get title() {
					return u();
				},
				get description() {
					return d();
				},
				compact: !0,
				icon: (e) => {
					Y_(e, {
						name: "ScrollText",
						size: 24
					});
				},
				$$slots: { icon: !0 }
			});
		}, i = (e) => {
			{
				let t = /* @__PURE__ */ M(() => V(f).noMatchDescription(V(D).length));
				tv(e, {
					get title() {
						return V(f).noMatchTitle;
					},
					get description() {
						return V(t);
					},
					compact: !0
				});
			}
		};
		K(n, (e) => {
			V(D).length === 0 ? e(r) : e(i, -1);
		}), j(t), W(e, t);
	}, qe = (e) => {
		var n = ny();
		let r;
		var a = I(n);
		q(a, 21, () => V(fe), (e) => `${e.source ?? ""}:${e.seq}`, (e, n) => {
			var r = ty();
			let a;
			var o = I(r), s = (e) => {
				var t = Zv(), r = R(t, !0);
				B(() => {
					vi(t, `width: ${V(ie) ?? ""}px`), G(r, V(n).seq);
				}), W(e, t);
			};
			K(o, (e) => {
				V(b) && e(s);
			});
			var c = z(o, 2), l = (e) => {
				var t = Qv(), r = R(t, !0);
				B((e) => {
					vi(t, `width: ${V(ae) ?? ""}px`), G(r, e);
				}, [() => kv(V(n).ts)]), W(e, t);
			};
			K(c, (e) => {
				V(y) && e(l);
			});
			var u = z(c, 2), d = (e) => {
				var r = $v(), i = R(r, !0);
				B((e) => {
					vi(r, `width: ${V(oe) ?? ""}px`), Y(r, "title", V(n).source), G(i, e);
				}, [() => t.labelOf ? t.labelOf(V(n).source ?? "") : Av(V(n).source ?? "")]), W(e, r);
			};
			K(u, (e) => {
				i() && e(d);
			});
			var f = z(u, 2), p = I(f), m = (e) => {
				var t = Fr();
				q(L(t), 17, () => Nv(V(n).text, V(ce)), Yr, (e, t) => {
					var n = ey(), r = R(n, !0);
					B(() => G(r, V(t))), W(e, n);
				}), W(e, t);
			}, h = (e) => {
				var t = Pr();
				B(() => G(t, V(n).text)), W(e, t);
			};
			K(p, (e) => {
				V(v) ? e(m) : e(h, -1);
			}), j(f), j(r), B((e) => a = J(r, 1, `row ${e ?? ""}`, "svelte-18qi5sk", a, { wrapped: V(v) }), [() => Ov(V(n))]), W(e, r);
		}), j(a), j(n), B(() => {
			r = vi(n, `height: ${V(ue) ?? ""}px`, r, { "min-width": V(pe) > 0 ? `${V(pe)}px` : void 0 }), vi(a, `transform: translateY(${V(de).offsetTop ?? ""}px)`);
		}), W(e, n);
	};
	K(Ue, (e) => {
		V(O).length === 0 ? e(Ke) : e(qe, -1);
	}), Hi(z(Ue, 2), (e) => F(h, e), () => V(h)), j(He), Hi(He, (e) => F(m, e), () => V(m));
	var Je = z(He, 2), Ye = I(Je), Xe = I(Ye);
	cv(Xe, {
		children: (e, t) => {
			we(), W(e, Pr("End"));
		},
		$$slots: { default: !0 }
	});
	var Ze = z(Xe, 2);
	cv(Ze, {
		children: (e, t) => {
			we(), W(e, Pr("Home"));
		},
		$$slots: { default: !0 }
	}), cv(z(Ze, 2), {
		children: (e, t) => {
			we(), W(e, Pr("/"));
		},
		$$slots: { default: !0 }
	}), we(), j(Ye);
	var Qe = z(Ye, 2), $e = (e) => {
		var n = ry(), r = I(n);
		Y_(r, {
			name: "ArrowDownToLine",
			size: 13
		});
		var i = z(r);
		j(n), B(() => G(i, ` ${V(f).jumpToLatest ?? ""}${t.live ? "" : " line"}`)), H("click", n, he), W(e, n);
	}, et = (e) => {
		var t = iy(), n = R(t, !0);
		B(() => G(n, V(f).following)), W(e, t);
	};
	K(Qe, (e) => {
		r() ? t.live && e(et, 1) : e($e);
	}), j(Je), j(k), B(() => vi(He, s() ? `height: ${o()}` : `max-height: ${o()}`)), Cr("scroll", He, me), W(e, k), Ge();
}
wr(["click"]);
//#endregion
//#region src/lib/stream.ts
function cy(e) {
	let t = "";
	return (n) => {
		t += n;
		let r;
		for (; (r = t.indexOf("\n\n")) !== -1;) {
			let n = t.slice(0, r);
			t = t.slice(r + 2);
			let i = "message", a = [];
			for (let e of n.split("\n")) e.startsWith(":") || (e.startsWith("event:") ? i = e.slice(6).trim() : e.startsWith("data:") && a.push(e.slice(5).replace(/^ /, "")));
			a.length > 0 && e(i, a.join("\n"));
		}
	};
}
async function ly(e, t, n) {
	let r = va("api/logs/stream");
	r.searchParams.set("name", e);
	let i = await oa.fetch(r, {
		headers: da(),
		signal: n
	});
	if (!i.ok || !i.body) throw Error(`log stream: HTTP ${i.status}`);
	let a = cy((e, n) => {
		e === "line" ? t.onLine(JSON.parse(n).line) : e === "reset" ? t.onReset?.() : e === "missing" ? t.onMissing?.() : e === "error" && t.onError?.(JSON.parse(n).detail);
	}), o = i.body.pipeThrough(new TextDecoderStream()).getReader();
	for (;;) {
		let { value: e, done: t } = await o.read();
		if (t) return;
		a(e);
	}
}
//#endregion
//#region src/lib/logs.ts
var uy = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})?)\s+(.*)$/s, dy = /(\berror|\bfail|\bfatal\b|\bexception\b|\btraceback\b|\bdenied\b|\brefused\b|\bcould not\b|\bcannot\b|\bunable\b)/i, fy = /(\bwarn|\bretry|\bretries\b|\bstale\b|\bslow\b|\bskip|\btimeout\b|\btimed out\b|\bexpired\b|\bnot queued\b)/i, py = /\b[\w.]+\s*=\s*(0|0\.0+|false|none|null)(?=\s|$)/gi, my = new Intl.DateTimeFormat(void 0, {
	hour12: !1,
	hour: "2-digit",
	minute: "2-digit",
	second: "2-digit"
});
function hy(e) {
	let t = e.replace(py, " ");
	return dy.test(t) ? "error" : fy.test(t) ? "warn" : "info";
}
function gy(e) {
	let t = new Date(e);
	return Number.isNaN(t.getTime()) ? "" : my.format(t);
}
function _y(e) {
	return typeof e == "string" ? e : JSON.stringify(e) ?? String(e);
}
function vy(e) {
	return Object.entries(e).filter(([e]) => e !== "ts").map(([e, t]) => `${e}=${_y(t)}`).join(" ");
}
function yy(e, t) {
	if (e.startsWith("{")) try {
		let n = JSON.parse(e);
		if (n && typeof n == "object" && !Array.isArray(n)) {
			let r = n, i = typeof r.ts == "string" ? r.ts : "", a = vy(r);
			return {
				index: t,
				time: i ? gy(i) : "",
				iso: i,
				text: a,
				level: hy(a),
				raw: e
			};
		}
	} catch {}
	let n = uy.exec(e);
	if (n) {
		let r = n[1], i = n[2];
		return {
			index: t,
			time: gy(r),
			iso: r,
			text: i,
			level: hy(i),
			raw: e
		};
	}
	return {
		index: t,
		time: "",
		iso: "",
		text: e,
		level: hy(e),
		raw: e
	};
}
function by(e, t, n) {
	let r = yy(e, t);
	return {
		source: n,
		seq: t,
		ts: r.iso,
		stream: r.level === "error" ? "stderr" : "stdout",
		text: r.text
	};
}
//#endregion
//#region src/panes/Logs.svelte
var xy = /* @__PURE__ */ U("<button type=\"button\" class=\"svelte-csaoik\"> </button>"), Sy = /* @__PURE__ */ U("<span class=\"chip warn\">Reconnecting</span>"), Cy = /* @__PURE__ */ U("<span class=\"chip ok\">Live</span>"), wy = /* @__PURE__ */ U("<span class=\"muted\">Waiting for this log file.</span>"), Ty = /* @__PURE__ */ U("<p class=\"error-text\"> </p>"), Ey = /* @__PURE__ */ U("<div class=\"toolbar log-toolbar svelte-csaoik\"><div class=\"segmented log-picker svelte-csaoik\" role=\"group\" aria-label=\"Log source\"></div> <span class=\"toolbar__spacer\"></span> <!> <!></div> <!> <!>", 1), Dy = {
	hash: "svelte-csaoik",
	code: ".log-toolbar.svelte-csaoik {margin-bottom:0.75rem;}.log-picker.svelte-csaoik button:where(.svelte-csaoik) {width:auto;min-width:4.5rem;padding:0 0.55rem;text-transform:capitalize;}"
};
function Oy(e, t) {
	We(t, !0), si(e, Dy);
	let n = [
		"hook",
		"worker",
		"web",
		"curriculum"
	], r = [
		1e3,
		2e3,
		5e3,
		1e4
	], i = 2e4, a = /* @__PURE__ */ P("worker"), o = /* @__PURE__ */ P([]), s = /* @__PURE__ */ P(!1), c = /* @__PURE__ */ P(!1), l = /* @__PURE__ */ P(!1), u = /* @__PURE__ */ P(!1), d = /* @__PURE__ */ P(null), f = /* @__PURE__ */ P(!0), p = null, m = null, h = 0, g = 1;
	function _() {
		m !== null && clearTimeout(m), m = null;
	}
	function v() {
		_(), p?.abort(), p = null, F(s, !1), F(c, !1);
	}
	function y(e, t) {
		let n = [...V(o), by(e, g, t)];
		g += 1, n.length > i ? (F(o, n.slice(n.length - i)), F(l, !0)) : F(o, n), h = 0;
	}
	function b() {
		let e = r[Math.min(h, r.length - 1)];
		h += 1, F(c, !0), m = setTimeout(() => {
			m = null, x();
		}, e);
	}
	function x() {
		_();
		let e = V(a), t = new AbortController();
		p = t, F(s, !0), F(c, !1), F(d, null), ly(e, {
			onLine: (n) => {
				p === t && (F(u, !1), F(d, null), y(n, e));
			},
			onReset: () => {
				p === t && (F(o, []), F(l, !1), g = 1);
			},
			onMissing: () => {
				p === t && F(u, !0);
			},
			onError: (e) => {
				p === t && F(d, e, !0);
			}
		}, t.signal).then(() => {
			p !== t || t.signal.aborted || (F(s, !1), b());
		}).catch((e) => {
			p !== t || t.signal.aborted || (F(s, !1), F(d, e instanceof Error ? e.message : String(e), !0), b());
		});
	}
	function S(e) {
		e !== V(a) && (v(), F(a, e, !0), F(o, []), F(l, !1), F(u, !1), F(d, null), g = 1, h = 0, x());
	}
	Ui(x), Wi(v);
	var C = Ey(), w = L(C), T = I(w);
	q(T, 21, () => n, Yr, (e, t) => {
		var n = xy(), r = R(n, !0);
		B(() => {
			Y(n, "aria-pressed", V(a) === V(t)), G(r, V(t));
		}), H("click", n, () => S(V(t))), W(e, n);
	}), j(T);
	var E = z(T, 4), ee = (e) => {
		W(e, Sy());
	}, te = (e) => {
		W(e, Cy());
	};
	K(E, (e) => {
		V(c) ? e(ee) : V(s) && e(te, 1);
	});
	var D = z(E, 2), O = (e) => {
		W(e, wy());
	};
	K(D, (e) => {
		V(u) && e(O);
	}), j(w);
	var ne = z(w, 2), re = (e) => {
		var t = Ty(), n = R(t);
		B(() => G(n, `Log stream error: ${V(d) ?? ""}`)), W(e, t);
	};
	K(ne, (e) => {
		V(d) && e(re);
	}), sy(z(ne, 2), {
		get lines() {
			return V(o);
		},
		get live() {
			return V(s);
		},
		get capped() {
			return V(l);
		},
		height: "min(64vh, 720px)",
		emptyTitle: "No output yet",
		emptyDescription: "Lines appear here as soon as this log writes them.",
		get follow() {
			return V(f);
		},
		set follow(e) {
			F(f, e, !0);
		}
	}), W(e, C), Ge();
}
wr(["click"]);
//#endregion
//#region src/App.svelte
var ky = /* @__PURE__ */ U("<span class=\"rail__count\"> </span>"), Ay = /* @__PURE__ */ U("<a><!> <span class=\"rail__text\"> </span> <!></a>"), jy = /* @__PURE__ */ U("<div class=\"rail__group\"><p class=\"rail__label\"> </p> <!></div>"), My = /* @__PURE__ */ U("<button type=\"button\"><!></button>"), Ny = /* @__PURE__ */ U("<a target=\"_blank\" rel=\"noopener\">Open review</a>"), Py = /* @__PURE__ */ U("<span class=\"chip warn\" title=\"A reload cannot fix this: the process runs the bundle it started with. Restart `sil web`.\">Server older than build</span>"), Fy = /* @__PURE__ */ U("<option> </option>"), Iy = /* @__PURE__ */ U("<button class=\"primary small\" title=\"A newer plugin build is on disk. Reload to run it.\"><!>New build: reload</button>"), Ly = /* @__PURE__ */ U("<button class=\"icon-button ghost\" aria-label=\"Reload UI\" title=\"Reload the UI from disk.\"><!></button>"), Ry = /* @__PURE__ */ U("<div><aside class=\"rail\" id=\"rail\"><div class=\"brand\"><span class=\"brand__mark\" aria-hidden=\"true\">sil</span> <span class=\"brand__text\"><span class=\"brand__name\">Self-improvement loop</span> <span class=\"brand__version\" title=\"self-improvement-loop version\"></span></span></div> <nav class=\"rail__nav\" aria-label=\"Panes\"></nav> <div class=\"rail__foot\"><p class=\"status-line\"><span></span> <span> </span></p> <div class=\"segmented\" role=\"group\" aria-label=\"Theme\"></div> <p class=\"rail__note\">Local console. Nothing here leaves this machine until you push a branch.</p></div></aside> <button class=\"scrim\" type=\"button\" aria-label=\"Close navigation\" tabindex=\"-1\"></button> <div class=\"column\"><header class=\"topbar\"><button class=\"icon-button ghost menu-button\" type=\"button\" aria-label=\"Open navigation\" aria-controls=\"rail\"><!></button> <p class=\"crumbs\"><span class=\"crumbs__world\"> </span> <span class=\"crumbs__world\" aria-hidden=\"true\">/</span> <strong> </strong></p> <div class=\"topbar__tools\"><!> <!> <label class=\"visually-hidden\" for=\"world-select\">World</label> <select id=\"world-select\" title=\"World\"></select> <!></div></header> <main><div class=\"page-head\"><h1> </h1> <p> </p></div> <div class=\"pane-transition\"><!></div></main></div></div> <!>", 1);
function zy(e, t) {
	We(t, !0);
	let n = {
		overview: {
			title: "Overview",
			blurb: "Where the loop stands right now, and what waits for you.",
			component: vl
		},
		queue: {
			title: "Queue",
			blurb: "Sessions the hook recorded, waiting for the worker to reflect on them.",
			component: Gl
		},
		reflections: {
			title: "Reflections",
			blurb: "What the loop learned from each session, grouped by pattern.",
			component: ud
		},
		review: {
			title: "Review",
			blurb: "Accept, reject or rehome the proposals staged for this world.",
			component: Qd
		},
		artifacts: {
			title: "Artifacts",
			blurb: "Promoted skills, hooks, rules and agents, with how they perform.",
			component: wg
		},
		loop: {
			title: "Loop",
			blurb: "Run the worker or the curriculum, and read the dry-run plan first.",
			component: Vg
		},
		models: {
			title: "Models",
			blurb: "Endpoints and the model each role calls. Keys stay in your environment.",
			component: P_
		},
		worlds: {
			title: "Worlds",
			blurb: Bs(oa.gateway),
			component: G_
		},
		logs: {
			title: "Logs",
			blurb: "Live tail of the hook, worker, web and curriculum logs.",
			component: Oy
		}
	}, r = [
		{
			label: "Watch",
			names: [
				"overview",
				"queue",
				"reflections",
				"logs"
			]
		},
		{
			label: "Decide",
			names: ["review", "artifacts"]
		},
		{
			label: "Configure",
			names: [
				"loop",
				"models",
				"worlds"
			]
		}
	];
	function i() {
		let e = window.location.hash.replace(/^#\/?/, "").split("/")[0] || "overview";
		return n[e] ? e : "overview";
	}
	let a = /* @__PURE__ */ P(Xt(i())), o = /* @__PURE__ */ P(!1), s = /* @__PURE__ */ P(void 0), c = /* @__PURE__ */ P(void 0);
	yn(() => {
		V(o) && V(s)?.querySelector(".rail__link")?.focus();
	});
	async function l() {
		V(o) && (F(o, !1), await dr(), V(c)?.focus());
	}
	let u = /* @__PURE__ */ P(Xt(Ds())), d = {
		light: "Light theme",
		dark: "Dark theme",
		system: "Follow the system theme"
	};
	function f(e) {
		F(u, e, !0), ks(e);
	}
	let p = /* @__PURE__ */ P(""), m = /* @__PURE__ */ P("Checking the worker"), h = /* @__PURE__ */ P(null), g = Vs, _ = null, v = null, y = 0, b = -1, x = /* @__PURE__ */ P(null), S = /* @__PURE__ */ P(null), C = /* @__PURE__ */ P(!1), w = /* @__PURE__ */ M(() => V(S) !== null && V(S) !== V(x));
	function T(e) {
		let t = i();
		if (t === V(a)) return;
		let n = window.location.href;
		history.replaceState(null, "", e.oldURL), ys.request(() => {
			history.replaceState(null, "", n), E(t);
		});
	}
	function E(e) {
		!matchMedia("(prefers-reduced-motion: reduce)").matches && typeof document.startViewTransition == "function" ? document.startViewTransition(() => (F(a, e, !0), dr())) : F(a, e, !0), F(o, !1);
	}
	function ee(e) {
		let t = e.currentTarget.value;
		e.currentTarget.value = Q.world, ys.request(() => {
			Q.world = t;
		});
	}
	async function te() {
		try {
			Q.worldNames = (await Z("worlds.list", {})).map((e) => e.name), Q.worldNames.includes(Q.world) || (Q.world = Q.worldNames[0] ?? "default");
		} catch (e) {
			$(`Could not load the world list: ${e.message}`);
		}
	}
	async function D(e = !1) {
		let { run: t, next: n } = Hs(g, e);
		if (g = n, !t) return;
		let r = Q.world;
		try {
			try {
				let e = await Z("worker.status", {});
				F(p, e.lock_held ? "busy" : "ok", !0), F(m, e.lock_held ? `Worker running${e.lock_pid === null ? "" : `, pid ${e.lock_pid}`}` : `Worker idle, ${e.pending} queued`, !0);
			} catch {
				F(p, "err"), F(m, "Worker state unknown");
			}
			let t = null;
			try {
				t = (await Z("review.queue", { world: r })).map((e) => e.pattern);
			} catch {
				t = null;
			}
			r !== v && (_ = null, v = r);
			let n = Date.now(), i = _ === null || n - y >= 6e4;
			if (e || i) try {
				_ = (await Z("curriculum.plan", { world: r })).actions.filter((e) => e.action === "escalate").map((e) => e.pattern), y = n;
			} catch {}
			r === Q.world && F(h, Fs(t, _), !0);
		} finally {
			let { rerun: e, next: t } = Us(g);
			g = t, e && D(!0);
		}
	}
	async function O() {
		try {
			let e = await Z("health.build", {});
			F(x, V(x) ?? e.build, !0), F(S, e.build, !0), F(C, e.server_stale, !0);
		} catch {}
	}
	Ui(() => {
		oa.gateway || (pa(), ga()), window.addEventListener("hashchange", T), te().then(() => D(!0)), oa.gateway || O();
		let e = As(() => Os(V(u))), t = matchMedia("(min-width: 45.0625rem)"), n = () => t.matches && F(o, !1);
		t.addEventListener("change", n);
		let r = setInterval(D, 1e4), i = oa.gateway ? void 0 : setInterval(O, 3e4);
		return () => {
			window.removeEventListener("hashchange", T), e(), t.removeEventListener("change", n), clearInterval(r), clearInterval(i);
		};
	}), yn(() => {
		V(a), Q.world;
		let e = Q.statusSeq, t = e !== b;
		b = e, D(t);
	});
	let ne = /* @__PURE__ */ M(() => n[V(a)]), re = /* @__PURE__ */ M(() => V(ne).component), ie = /* @__PURE__ */ M(() => V(h) ?? 0);
	var ae = Ry();
	Cr("keydown", $t, (e) => e.key === "Escape" && l());
	var oe = L(ae);
	let se;
	var ce = I(oe), le = I(ce), ue = z(I(le), 2), de = z(I(ue), 2);
	de.textContent = "v1.10.0", j(ue), j(le);
	var fe = z(le, 2);
	q(fe, 21, () => r, Yr, (e, t) => {
		var r = jy(), i = I(r), o = R(i, !0);
		q(z(i, 2), 17, () => V(t).names, Yr, (e, t) => {
			var r = Ay();
			let i;
			var o = I(r);
			Ks(o, { get name() {
				return V(t);
			} });
			var s = z(o, 2), c = R(s, !0), l = z(s, 2), u = (e) => {
				var t = ky(), n = R(t, !0);
				B(() => {
					Y(t, "aria-label", `${V(ie)} waiting`), G(n, V(ie));
				}), W(e, t);
			};
			K(l, (e) => {
				V(t) === "review" && V(ie) > 0 && e(u);
			}), j(r), B(() => {
				Y(r, "href", `#/${V(t)}`), i = J(r, 1, "rail__link", null, i, { "is-active": V(t) === V(a) }), Y(r, "aria-current", V(t) === V(a) ? "page" : void 0), Y(r, "title", n[V(t)].title), Y(r, "aria-label", V(t) === "review" && V(ie) > 0 ? `${n[V(t)].title}, ${V(ie)} waiting` : n[V(t)].title), G(c, n[V(t)].title);
			}), W(e, r);
		}), j(r), B(() => G(o, V(t).label)), W(e, r);
	}), j(fe);
	var pe = z(fe, 2), me = I(pe), he = I(me), ge = R(z(he, 2), !0);
	j(me);
	var _e = z(me, 2);
	q(_e, 21, () => Cs, Yr, (e, t) => {
		var n = My();
		Ks(I(n), {
			get name() {
				return V(t);
			},
			size: 14
		}), j(n), B(() => {
			Y(n, "aria-pressed", V(u) === V(t)), Y(n, "aria-label", d[V(t)]), Y(n, "title", d[V(t)]);
		}), H("click", n, () => f(V(t))), W(e, n);
	}), j(_e), we(2), j(pe), j(ce), Hi(ce, (e) => F(s, e), () => V(s));
	var ve = z(ce, 2), ye = z(ve, 2), be = I(ye), k = I(be);
	Ks(I(k), { name: "menu" }), j(k), Hi(k, (e) => F(c, e), () => V(c));
	var xe = z(k, 2), A = I(xe), Se = R(A, !0), Ce = R(z(A, 4), !0);
	j(xe);
	var Te = z(xe, 2), Ee = I(Te), De = (e) => {
		var t = Ny();
		B((e) => Y(t, "href", e), [() => aa(window.location)]), W(e, t);
	};
	K(Ee, (e) => {
		na && !oa.gateway && e(De);
	});
	var Oe = z(Ee, 2), ke = (e) => {
		W(e, Py());
	};
	K(Oe, (e) => {
		V(C) && e(ke);
	});
	var Ae = z(Oe, 4);
	q(Ae, 21, () => Q.worldNames, Yr, (e, t) => {
		var n = Fy(), r = R(n, !0), i = {};
		B(() => {
			G(r, V(t)), i !== (i = V(t)) && (n.value = (n.__value = i) ?? "");
		}), W(e, n);
	}), j(Ae);
	var je;
	Si(Ae);
	var Me = z(Ae, 2), Ne = (e) => {}, Pe = (e) => {
		var t = Iy();
		Ks(I(t), {
			name: "reload",
			size: 13
		}), we(), j(t), H("click", t, () => ha(V(S))), W(e, t);
	}, Fe = (e) => {
		var t = Ly();
		Ks(I(t), { name: "reload" }), j(t), H("click", t, () => ha(V(S))), W(e, t);
	};
	K(Me, (e) => {
		oa.gateway ? e(Ne) : V(w) ? e(Pe, 1) : e(Fe, -1);
	}), j(Te), j(be);
	var Ie = z(be, 2), Le = I(Ie), Re = I(Le), ze = R(Re, !0), Be = R(z(Re, 2), !0);
	j(Le);
	var Ve = z(Le, 2);
	Jr(I(Ve), () => `${V(a)}:${Q.world}`, (e) => {
		var t = Fr();
		oi(L(t), () => V(re), (e, t) => {
			t(e, {});
		}), W(e, t);
	}), j(Ve), j(Ie), j(ye), j(oe), Js(z(oe, 2), {}), B(() => {
		se = J(oe, 1, "app", null, se, { "nav-open": V(o) }), Y(me, "title", V(m)), J(he, 1, `dot ${V(p)}`), G(ge, V(m)), ye.inert = V(o), Y(k, "aria-expanded", V(o)), G(Se, Q.world), G(Ce, V(ne).title), je !== (je = Q.world) && (Ae.value = (Ae.__value = je) ?? "", xi(Ae, je)), G(ze, V(ne).title), G(Be, V(ne).blurb);
	}), H("click", ve, l), H("click", k, () => F(o, !0)), H("change", Ae, ee), W(e, ae), Ge();
}
wr(["click", "change"]);
//#endregion
//#region src/lib/scope-css.ts
var By = /:root(?![\w-])/g, Vy = /\[data-theme=(["']?)dark\1\]/g, Hy = /(^|[}\s;])body(?=\s*\{)/g;
function Uy(e, t) {
	return e.replace(Vy, ":host([data-theme=\"dark\"])").replace(By, ":host").replace(Hy, `$1.${t}`);
}
//#endregion
//#region src/gateway/transport.ts
var Wy = "http://sil.gateway.invalid/", Gy = 2e3, Ky = 2e3;
function qy(e, t) {
	return new Response(JSON.stringify(t), {
		status: e,
		headers: { "content-type": "application/json" }
	});
}
function Jy(e) {
	return e?.reason instanceof Error ? e.reason : new DOMException("The operation was aborted.", "AbortError");
}
async function Yy(e, t, n, r) {
	if (r?.aborted) throw Jy(r);
	let i, a = e("plugins.sessionAction", {
		pluginId: Gi,
		actionId: t,
		payload: n
	});
	try {
		i = r ? await Promise.race([a, new Promise((e, t) => r.addEventListener("abort", () => t(Jy(r)), { once: !0 }))]) : await a;
	} catch (e) {
		if (r?.aborted) throw Jy(r);
		return qy(502, { detail: `gateway: ${e instanceof Error ? e.message : String(e)}` });
	}
	let o = i;
	if (o?.ok !== !0) return qy(502, { detail: typeof o?.error == "string" ? o.error : "gateway returned an invalid reply" });
	let s = o.result ?? {}, c = typeof s.body == "string" ? s.body : Array.isArray(s.chunks) && s.chunks.every((e) => typeof e == "string") ? s.chunks.join("") : null;
	return typeof s.status != "number" || c === null ? qy(502, { detail: "gateway returned an invalid reply" }) : new Response(c, {
		status: s.status,
		headers: { "content-type": "application/json" }
	});
}
function Xy(e, t) {
	let n = e instanceof Request ? e.url : String(e);
	return {
		url: new URL(n, Wy),
		method: (t?.method ?? (e instanceof Request ? e.method : "GET")).toUpperCase(),
		body: t?.body,
		signal: t?.signal ?? (e instanceof Request ? e.signal : void 0)
	};
}
function Zy(e, t) {
	for (let n = Math.min(e.length, t.length); n > 0; n--) {
		let r = !0;
		for (let i = 0; i < n; i++) if (t[i] !== e[e.length - n + i]) {
			r = !1;
			break;
		}
		if (r) return t.slice(n);
	}
	return [...t];
}
function Qy(e, t, n, r) {
	let i = new TextEncoder(), a = null, o = !1, s = new ReadableStream({
		start(s) {
			let c = (e, t) => {
				o || s.enqueue(i.encode(`event: ${e}\ndata: ${JSON.stringify(t)}\n\n`));
			};
			n?.addEventListener("abort", () => {
				if (!o) {
					o = !0, a && clearTimeout(a);
					try {
						s.close();
					} catch {}
				}
			}, { once: !0 });
			let l = null, u = -1, d = !1, f = !1, p = async () => {
				let n = await Yy(e, Zi("logs.tail", "read"), {
					path: "api/logs/tail",
					query: {
						name: t,
						lines: String(Ky)
					}
				});
				if (o) return;
				let r = await n.text();
				if (!n.ok) {
					f || c("error", { detail: JSON.parse(r).detail ?? `HTTP ${n.status}` }), f = !0;
					return;
				}
				f = !1;
				let i = JSON.parse(r);
				if (!i.exists) {
					d || c("missing", {}), d = !0, l !== null && c("reset", {}), l = null, u = -1;
					return;
				}
				if (d = !1, l === null) for (let e of i.lines.slice(-200)) c("line", { line: e });
				else if (i.size < u) {
					c("reset", {});
					for (let e of i.lines) c("line", { line: e });
				} else if (i.size > u) for (let e of Zy(l, i.lines)) c("line", { line: e });
				l = i.lines, u = i.size;
			}, m = async () => {
				try {
					await p();
				} catch (e) {
					f || c("error", { detail: e instanceof Error ? e.message : String(e) }), f = !0;
				}
				o || (a = setTimeout(() => void m(), r));
			};
			m();
		},
		cancel() {
			o = !0, a && clearTimeout(a);
		}
	});
	return new Response(s, {
		status: 200,
		headers: { "content-type": "text/event-stream" }
	});
}
function $y(e, t = {}) {
	return async (n, r) => {
		let { url: i, method: a, body: o, signal: s } = Xy(n, r), c = i.pathname.replace(/^\//, "");
		if (!Yi(c)) return qy(404, { detail: `not a sil web API path: /${c}` });
		if (c === "api/logs/stream") return a === "GET" ? Qy(e, i.searchParams.get("name") ?? "", s, t.logPollMs ?? Gy) : qy(405, { detail: "method not allowed" });
		let l = Xi(c);
		if (a === "GET" || a === "HEAD") return Yy(e, Zi(l, "read"), {
			path: c,
			query: Object.fromEntries(i.searchParams)
		}, s);
		if (a !== "POST") return qy(405, { detail: "method not allowed" });
		let u;
		try {
			u = typeof o == "string" && o !== "" ? JSON.parse(o) : {};
		} catch {
			return qy(400, { detail: "request body is not JSON" });
		}
		return Yy(e, Zi(l, "local"), {
			path: c,
			body: u
		}, s);
	};
}
//#endregion
//#region src/gateway/entry.ts
var eb = "sil-console", tb = "sil-gateway", nb = `
.${tb} { height: 100%; overflow: auto; position: relative; }
.${tb} .app { min-height: 100%; }
.${tb} .rail { height: auto; max-height: 100%; }
`;
function rb(e, t) {
	let n = document.createElement("div");
	n.style.display = "block", n.style.height = "100%", t.appendChild(n);
	let r = n.attachShadow({ mode: "open" }), i = document.createElement("style");
	i.textContent = Uy(Qi, tb) + nb;
	let a = document.createElement("div");
	a.className = tb;
	let o = document.createElement("div"), s = document.createElement("div");
	a.append(o, s), r.append(i, a), sa({
		gateway: !0,
		fetch: $y((t, n) => e.request(t, n)),
		base: () => Wy,
		overlayRoot: () => s,
		themeRoot: () => n
	}), ia(!e.connection.canWrite), Os(Ds());
	let c = Vr(zy, { target: o });
	return () => {
		Gr(c), n.remove();
	};
}
var ib = {
	id: Gi,
	activate(e) {
		let t = e.ui.registerPage({
			id: eb,
			label: "Self-improvement",
			mount: (t) => ({ dispose: rb(e, t) })
		}), n = e.ui.registerNavigation({
			id: eb,
			label: "Self-improvement",
			page: { id: eb },
			icon: "fileText"
		});
		return () => {
			n(), t();
		};
	}
};
//#endregion
export { eb as PAGE_ID, ib as default, rb as mountConsole };
