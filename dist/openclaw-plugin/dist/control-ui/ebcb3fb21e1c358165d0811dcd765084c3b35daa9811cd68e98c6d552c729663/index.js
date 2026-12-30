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
var h = 1024, g = 2048, _ = 4096, v = 8192, y = 16384, b = 32768, x = 1 << 25, S = 65536, C = 1 << 19, w = 1 << 20, T = 1 << 25, E = 65536, ee = 1 << 21, te = 1 << 22, ne = 1 << 23, D = Symbol("$state"), re = Symbol("component"), ie = Symbol("legacy props"), ae = Symbol(""), oe = Symbol("attributes"), se = Symbol("class"), ce = Symbol("style"), le = Symbol("text"), ue = Symbol("form reset"), de = new class extends Error {
	name = "StaleReactionError";
	message = "The reaction that called `getAbortSignal()` was re-run or destroyed";
}(), fe = !!globalThis.document?.contentType && /* @__PURE__ */ globalThis.document.contentType.includes("xml"), pe = {}, me = Symbol("uninitialized"), he = "http://www.w3.org/1999/xhtml", ge = "http://www.w3.org/2000/svg", _e = "http://www.w3.org/1998/Math/MathML";
function ve() {
	console.warn("https://svelte.dev/e/derived_inert");
}
function ye(e) {
	console.warn("https://svelte.dev/e/hydration_mismatch");
}
function O() {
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
	if (e === null) throw ye(), pe;
	return A = e;
}
function Ce() {
	return Se(/* @__PURE__ */ sn(A));
}
function j(e) {
	if (k) {
		if (/* @__PURE__ */ sn(A) !== null) throw ye(), pe;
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
	if (!e || e.nodeType !== 8) throw ye(), pe;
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
	return i(e, re, { value: !0 }), e;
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
			if (!e.defaultPrevented) for (let t of e.target.elements) t[ue]?.();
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
	let i = e[ue];
	e[ue] = i ? () => {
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
		v: me,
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
	var i = void 0, a = Wt(me), o = !Hn, s = /* @__PURE__ */ new Set();
	return Cn(() => {
		var t = Gn, n = p();
		i = n.promise;
		try {
			Promise.resolve(e()).then(n.resolve, (e) => {
				e !== de && n.reject(e);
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
			l?.(), s.delete(n), t !== ht && (c.activate(), t ? (a.f |= ne, Kt(a, t)) : (a.f & 8388608 && (a.f ^= ne), Kt(a, e)), c.deactivate());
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
	if (!Bn && r !== null && e.v !== me && r.f & 24576) return ve(), e.v;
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
		t.ac.abort(de), t.ac = null;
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
		e.v !== me && !this.previous.has(e) && this.previous.set(e, e.v), e.f & 8388608 || (this.current.set(e, [t, n]), Tt?.set(e, t)), this.is_fork || (e.v = t);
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
	if (typeof t != "object" || !t || D in t || re in t) return t;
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
					let e = f(() => /* @__PURE__ */ P(me, u));
					r.set(t, e), Jt(o);
				}
			} else F(n, me), Jt(o);
			return !0;
		},
		get(e, n, i) {
			if (n === D) return t;
			var o = r.get(n), s = n in e;
			if (o === void 0 && (!s || a(e, n)?.writable) && (o = f(() => /* @__PURE__ */ P(Xt(s ? e[n] : me), u)), r.set(n, o)), o !== void 0) {
				var c = V(o);
				return c === me ? void 0 : c;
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
				if (a !== void 0 && o !== me) return {
					enumerable: !0,
					configurable: !0,
					value: o,
					writable: !0
				};
			}
			return n;
		},
		has(e, t) {
			if (t === D) return !0;
			var n = r.get(t), i = n !== void 0 && n.v !== me || Reflect.has(e, t);
			return (n !== void 0 || Gn !== null && (!i || a(e, t)?.writable)) && (n === void 0 && (n = f(() => /* @__PURE__ */ P(i ? Xt(e[t]) : me, u)), r.set(t, n)), V(n) === me) ? !1 : i;
		},
		set(e, t, n, s) {
			var c = r.get(t), l = t in e;
			if (i && t === "length") for (var d = n; d < c.v; d += 1) {
				var p = r.get(d + "");
				p === void 0 ? d in e && (p = f(() => /* @__PURE__ */ P(me, u)), r.set(d + "", p)) : F(p, me);
			}
			if (c === void 0) (!l || a(e, t)?.writable) && (c = f(() => /* @__PURE__ */ P(void 0, u)), F(c, Xt(n)), r.set(t, c));
			else {
				l = c.v !== me;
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
				return t === void 0 || t.v !== me;
			});
			for (var [n, i] of r) i.v !== me && !(n in e) && t.push(n);
			return t;
		},
		setPrototypeOf() {
			ze();
		}
	});
}
function Zt(e) {
	try {
		if (typeof e == "object" && e && D in e) return e[D];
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
		tn = a(t, "firstChild").get, nn = a(t, "nextSibling").get, u(e) && (e[se] = void 0, e[oe] = null, e[ce] = void 0, e.__e = void 0), u(n) && (n[le] = void 0);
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
	if (t === null) return Hn.f |= ne, e;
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
			e.abort(de);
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
		e.ac.abort(de);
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
		return e.f & 8388608 && (e.f ^= ne), d;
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
		s.f & 512 && (s.f ^= 512, s.f &= ~E), s.v !== me && et(s), s.ac !== null && ct(() => {
			s.ac.abort(de), s.ac = null, $e(s, g);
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
	if (e.v === me) return !0;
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
		if (D in e) gr(e);
		else if (!Array.isArray(e)) for (let t in e) {
			let n = e[t];
			typeof n == "object" && n && D in n && gr(n);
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
	n !== (e[le] ??= e.nodeValue) && (e[le] = n, e.nodeValue = `${n}`);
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
			if (o && (n.c = o), a && (i.$$events = a), k && jr(t, null), l = e(t, i) || Ke(), k && (Gn.nodes.end = A, A === null || A.nodeType !== 8 || A.data !== "]")) throw ye(), pe;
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
				if (l === null) throw ye(), pe;
				jr(A, u), o = Se(l);
				return;
			}
			var d = un(r ? "svg" : i ? "math" : "template", r ? ge : i ? _e : void 0);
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
	var o = e[se];
	if (k || o !== n || o === void 0) {
		var s = pi(n, r, a);
		(!k || s !== e.getAttribute("class")) && (s == null ? e.removeAttribute("class") : t ? e.className = s : e.setAttribute("class", s)), e[se] = n;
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
	var i = e[ce];
	if (k || i !== t) {
		var a = gi(t, r);
		(!k || a !== e.getAttribute("style")) && (a == null ? e.removeAttribute("style") : e.style.cssText = a), e[ce] = t;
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
		if (!e(n)) return O();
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
var Ei = Symbol("is custom element"), Di = Symbol("is html"), Oi = fe ? "link" : "LINK", ki = fe ? "progress" : "PROGRESS";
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
		e[ue] = n, Xe(n), st();
	}
}
function ji(e, t) {
	var n = Mi(e);
	n.value !== (n.value = t ?? void 0) && (e.value !== t || t === 0 && e.nodeName === ki) && (e.value = t ?? "");
}
function Y(e, t, n, r) {
	var i = Mi(e);
	k && (i[t] = e.getAttribute(t), t === "src" || t === "srcset" || t === "href" && e.nodeName === Oi) || i[t] !== (i[t] = n) && (t === "loading" && (e[ae] = n), n == null ? e.removeAttribute(t) : typeof n != "string" && Pi(e).has(t) ? e[t] = n : e.setAttribute(t, n));
}
function Mi(e) {
	return e[oe] ??= {
		[Ei]: e.nodeName.includes("-"),
		[Di]: e.namespaceURI === he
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
	return e === t || e?.[D] === t;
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
		var p = D in e || ie in e;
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
	"lessons.inbox": "world",
	"logs.tail": "installation",
	"review.revise": "world",
	"artifacts.preview": "world",
	"artifacts.external": "world",
	"artifacts.externalPreview": "world",
	"artifacts.verify": "world",
	"artifacts.refine": "world",
	"requests.list": "world",
	"requests.refine": "world",
	"requests.retire": "world",
	"requests.cancel": "world",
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
function Vs(e) {
	return e.sources?.length ? e.sources.join(", ") : e.source_count > 0 ? `${e.source_count} reflection(s), ids left out to fit the console reply` : "unavailable";
}
//#endregion
//#region src/lib/poll.ts
var Hs = {
	busy: !1,
	queuedForce: !1
};
function Us(e, t) {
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
function Ws(e) {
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
var Gs = {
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
}, Ks = /* @__PURE__ */ Nr("<svg class=\"icon\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"></svg>");
function qs(e, t) {
	let n = X(t, "size", 3, 16);
	var r = Ks();
	ii(r, () => Gs[t.name], !0), j(r), B(() => {
		Y(r, "width", n()), Y(r, "height", n());
	}), W(e, r);
}
//#endregion
//#region src/components/Toast.svelte
var Js = /* @__PURE__ */ U("<div id=\"toast\"> </div>");
function Ys(e, t) {
	We(t, !0);
	let n = /* @__PURE__ */ M(() => bs.current ? `toast ${bs.current.kind} show` : "toast");
	var r = Js(), i = R(r, !0);
	B(() => {
		J(r, 1, di(V(n))), G(i, bs.current?.message ?? "");
	}), W(e, r), Ge();
}
//#endregion
//#region src/lib/format.ts
var Xs = 6e4, Zs = 60 * Xs, Qs = 24 * Zs;
function $s(e) {
	if (!e) return "never";
	let t = new Date(e);
	if (Number.isNaN(t.getTime())) return "invalid date";
	let n = new Intl.DateTimeFormat(void 0, {
		dateStyle: "short",
		timeStyle: "short"
	}).format(t), r = Date.now() - t.getTime();
	if (r < 0 || r >= Qs) return n;
	if (r < Xs) return `${n} (just now)`;
	let i = Math.floor(r / Xs);
	return i < 60 ? `${n} (${i} min ago)` : `${n} (${Math.floor(r / Zs)} h ago)`;
}
function ec(e) {
	if (!Number.isFinite(e) || e <= 0) return "0 s";
	if (e < 10) return `${Math.round(e * 10) / 10} s`;
	let t = Math.round(e);
	return t < 60 ? `${t} s` : `${Math.floor(t / 60)} min ${t % 60} s`;
}
function tc(e, t) {
	return `${e} ${t}${e === 1 ? "" : "s"}`;
}
//#endregion
//#region src/lib/worker-types.ts
function nc(e) {
	return typeof e == "object" && !!e && "error" in e && typeof e.error == "string";
}
function rc(e) {
	if (typeof e != "object" || !e) return !1;
	let t = e;
	return typeof t.world == "string" && Array.isArray(t.staged) && Array.isArray(t.merged) && typeof t.started == "string";
}
function ic(e) {
	return Object.entries(e).map(([e, t]) => nc(t) ? {
		world: e,
		report: null,
		error: t.error
	} : rc(t) ? {
		world: e,
		report: t,
		error: null
	} : {
		world: e,
		report: null,
		error: "unrecognized curriculum result"
	});
}
function ac(e) {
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
var oc = /* @__PURE__ */ U("<p class=\"muted\">No worker status yet.</p>"), sc = /* @__PURE__ */ U("<div class=\"empty\"><strong>No worker status yet.</strong> Run the worker once to populate this pane.</div>"), cc = /* @__PURE__ */ U("<div class=\"meta\"><span></span> <span> </span> <span class=\"chip\">pending <strong> </strong></span> <span class=\"chip\">done <strong> </strong></span> <span>failed <strong> </strong></span> <span class=\"chip\"> </span></div>"), lc = /* @__PURE__ */ U("<p class=\"muted\">Nothing reflected.</p>"), uc = /* @__PURE__ */ U("<li class=\"mono\"> </li>"), dc = /* @__PURE__ */ U("<p class=\"muted\"> </p>"), fc = /* @__PURE__ */ U("<ul class=\"list\"></ul> <!>", 1), pc = /* @__PURE__ */ U("<p class=\"muted\">Nothing failed.</p>"), mc = /* @__PURE__ */ U("<p class=\"muted\">Nothing skipped.</p>"), hc = /* @__PURE__ */ U("<div class=\"meta\"><span class=\"chip\"> </span></div> <div class=\"run-lists svelte-vc9ed4\"><div class=\"svelte-vc9ed4\"><div class=\"muted\">Reflected</div> <!></div> <div class=\"svelte-vc9ed4\"><div class=\"muted\">Failed</div> <!></div> <div class=\"svelte-vc9ed4\"><div class=\"muted\">Skipped</div> <!></div></div>", 1), gc = /* @__PURE__ */ U("<div class=\"empty\"><strong> </strong> </div>"), _c = /* @__PURE__ */ U("<span class=\"chip\">dry run</span>"), vc = /* @__PURE__ */ U("<li> <!></li>"), yc = /* @__PURE__ */ U("<ul class=\"list muted\"></ul>"), bc = /* @__PURE__ */ U("<td> <!></td> <td class=\"num\"> <!></td> <td class=\"num\"> </td> <td class=\"num\"> </td> <td class=\"num\"> </td> <td class=\"num\"> </td> <td> </td> <td> </td> <td> </td>", 1), xc = /* @__PURE__ */ U("<td> </td> <td colspan=\"8\" class=\"error-text\"> </td>", 1), Sc = /* @__PURE__ */ U("<tr><!></tr>"), Cc = /* @__PURE__ */ U("<div class=\"table-wrap\"><table><thead><tr><th scope=\"col\">world</th><th scope=\"col\" class=\"num\">staged</th><th scope=\"col\" class=\"num\">merged</th><th scope=\"col\" class=\"num\">gated out</th><th scope=\"col\" class=\"num\">dropped</th><th scope=\"col\" class=\"num\">escalated</th><th scope=\"col\">started</th><th scope=\"col\">duration</th><th scope=\"col\">error</th></tr></thead><tbody></tbody></table></div>"), wc = /* @__PURE__ */ U("<div class=\"empty\"><strong>No curriculum data yet.</strong> Run the curriculum to see staged, merged and gated patterns per world.</div>"), Tc = /* @__PURE__ */ U("<tr><td> </td><td> </td></tr>"), Ec = /* @__PURE__ */ U("<div class=\"table-wrap\"><table><thead><tr><th scope=\"col\">world</th><th scope=\"col\">last pass</th></tr></thead><tbody></tbody></table></div>"), Dc = /* @__PURE__ */ U("<div class=\"empty\"><strong>No curriculum runs recorded.</strong> Run the curriculum for a world to see its last pass time here.</div>"), Oc = /* @__PURE__ */ U("<div class=\"panel\"><div class=\"panel__head\"><span></span> <h3> </h3> <span class=\"spacer\"></span> <span class=\"chip\">pending <strong> </strong></span> <span class=\"chip\">done <strong> </strong></span> <span>failed <strong> </strong></span> <span class=\"chip\"> </span></div></div> <div class=\"panel\"><div class=\"panel__head\"><h3>Last run</h3></div> <div class=\"panel__body\"><!></div></div> <div class=\"panel\"><div class=\"panel__head\"><h3>Curriculum</h3></div> <div class=\"panel__body\"><!></div></div> <div class=\"panel\"><div class=\"panel__head\"><h3>Last curriculum pass per world</h3></div> <div class=\"panel__body\"><!></div></div>", 1), kc = {
	hash: "svelte-vc9ed4",
	code: ".run-lists.svelte-vc9ed4 {display:flex;gap:1.5rem;flex-wrap:wrap;margin-top:0.5rem;}.run-lists.svelte-vc9ed4 > div:where(.svelte-vc9ed4) {min-width:10rem;}"
};
function Ac(e, t) {
	We(t, !0), si(e, kc);
	let n = X(t, "compact", 3, !1);
	function r(e) {
		return e.lock_held ? e.lock_pid === null ? "Running" : `Running, pid ${e.lock_pid}` : "Idle";
	}
	function i(e) {
		return e.finished ? ec((new Date(e.finished).getTime() - new Date(e.started).getTime()) / 1e3) : "not finished";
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
			W(e, oc());
		}, a = (e) => {
			W(e, sc());
		};
		K(r, (e) => {
			n() ? e(i) : e(a, -1);
		}), W(e, t);
	}, p = (e) => {
		var n = cc(), i = I(n), a = z(i, 2), o = R(a, !0), s = z(a, 2), c = R(z(I(s)), !0);
		j(s);
		var l = z(s, 2), u = R(z(I(l)), !0);
		j(l);
		var d = z(l, 2), f = R(z(I(d)), !0);
		j(d);
		var p = R(z(d, 2));
		j(n), B((e, n) => {
			J(i, 1, di(t.status.lock_held ? "dot busy" : "dot ok")), G(o, e), G(c, t.status.pending), G(u, t.status.done), J(d, 1, di(t.status.failed > 0 ? "chip err" : "chip")), G(f, t.status.failed), G(p, `last run ${n ?? ""}`);
		}, [() => r(t.status), () => $s(t.status.last_run)]), W(e, n);
	}, h = (e) => {
		var n = Oc(), u = L(n), d = I(u), f = I(d), p = z(f, 2), h = R(p, !0), g = z(p, 4), _ = R(z(I(g)), !0);
		j(g);
		var v = z(g, 2), y = R(z(I(v)), !0);
		j(v);
		var b = z(v, 2), x = R(z(I(b)), !0);
		j(b);
		var S = R(z(b, 2));
		j(d), j(u);
		var C = z(u, 2), w = z(I(C), 2), T = I(w), E = (e) => {
			let n = /* @__PURE__ */ M(() => t.status.last_summary);
			var r = hc(), i = L(r), a = R(I(i));
			j(i);
			var o = z(i, 2), c = I(o), l = z(I(c), 2), u = (e) => {
				W(e, lc());
			}, d = (e) => {
				var t = fc(), r = L(t);
				q(r, 20, () => V(n).reflected, (e) => e, (e, t) => {
					var n = uc(), r = R(n, !0);
					B(() => G(r, t)), W(e, n);
				}), j(r);
				var i = z(r, 2), a = (e) => {
					var t = dc(), r = R(t);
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
				W(e, pc());
			}, h = (e) => {
				var t = fc(), r = L(t);
				q(r, 20, () => V(n).failed, (e) => e, (e, t) => {
					var n = uc(), r = R(n, !0);
					B(() => G(r, t)), W(e, n);
				}), j(r);
				var i = z(r, 2), a = (e) => {
					var t = dc(), r = R(t);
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
				W(e, mc());
			}, y = (e) => {
				var t = fc(), r = L(t);
				q(r, 20, () => V(n).skipped, (e) => e, (e, t) => {
					var n = uc(), r = R(n, !0);
					B(() => G(r, t)), W(e, n);
				}), j(r);
				var i = z(r, 2), a = (e) => {
					var t = dc(), r = R(t);
					B((e) => G(r, `+${e ?? ""} more`), [() => s(V(n).skipped, V(n).counts?.skipped)]), W(e, t);
				}, o = /* @__PURE__ */ M(() => s(V(n).skipped, V(n).counts?.skipped) > 0);
				K(i, (e) => {
					V(o) && e(a);
				}), W(e, t);
			};
			K(_, (e) => {
				V(n).skipped.length === 0 ? e(v) : e(y, -1);
			}), j(g), j(o), B((e) => G(a, `duration ${e ?? ""}`), [() => ec(V(n).duration_s)]), W(e, r);
		}, ee = (e) => {
			let t = /* @__PURE__ */ M(() => ac(oa.gateway));
			var n = gc(), r = I(n), i = R(r, !0), a = z(r);
			j(n), B(() => {
				G(i, V(t).title), G(a, ` ${V(t).detail ?? ""}`);
			}), W(e, n);
		};
		K(T, (e) => {
			t.status.last_summary ? e(E) : e(ee, -1);
		}), j(w), j(C);
		var te = z(C, 2), ne = z(I(te), 2), D = I(ne), re = (e) => {
			var n = Cc(), r = I(n), s = z(I(r));
			q(s, 21, () => ic(t.status.last_summary.curriculum), (e) => e.world, (e, t) => {
				var n = Sc(), r = I(n), s = (e) => {
					let n = /* @__PURE__ */ M(() => V(t).report);
					var r = bc(), s = L(r), u = I(s), d = z(u), f = (e) => {
						W(e, _c());
					};
					K(d, (e) => {
						V(n).dry_run && e(f);
					}), j(s);
					var p = z(s, 2), h = I(p), g = z(h), _ = (e) => {
						var t = yc();
						q(t, 21, () => Object.entries(V(n).routed), ([e, t]) => e, (e, t) => {
							var r = /* @__PURE__ */ M(() => m(V(t), 2));
							let i = () => V(r)[0], a = () => V(r)[1];
							var o = vc(), s = I(o), c = z(s), l = (e) => {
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
					var y = z(p, 2), b = R(y, !0), x = z(y, 2), S = R(x, !0), C = z(x, 2), w = R(C, !0), T = z(C, 2), E = R(T, !0), ee = z(T, 2), te = R(ee, !0), ne = z(ee, 2), D = R(ne, !0), re = z(ne, 2), ie = R(re, !0);
					B((e, r, i, a, o, s, c, l) => {
						G(u, `${V(t).world ?? ""} `), Y(p, "title", e), G(h, `${V(n).staged.length ?? ""} `), G(b, V(n).merged.length), Y(x, "title", r), G(S, i), Y(C, "title", a), G(w, o), Y(T, "title", s), G(E, V(n).escalations?.length ?? 0), G(te, c), G(D, l), J(re, 1, di(V(n).error ? "error-text" : "")), G(ie, V(n).error ?? "");
					}, [
						() => V(n).staged.join(", ") || "none",
						() => l(V(n)),
						() => Object.keys(V(n).gated_out).length,
						() => o(V(n)),
						() => a(V(n)),
						() => c(V(n)),
						() => $s(V(n).started),
						() => i(V(n))
					]), W(e, r);
				}, u = (e) => {
					var n = xc(), r = L(n), i = R(r, !0), a = R(z(r, 2), !0);
					B(() => {
						G(i, V(t).world), G(a, V(t).error ?? "Unknown error.");
					}), W(e, n);
				};
				K(r, (e) => {
					V(t).report ? e(s) : e(u, -1);
				}), j(n), W(e, n);
			}), j(s), j(r), j(n), W(e, n);
		}, ie = /* @__PURE__ */ M(() => t.status.last_summary && Object.keys(t.status.last_summary.curriculum).length > 0), ae = (e) => {
			W(e, wc());
		};
		K(D, (e) => {
			V(ie) ? e(re) : e(ae, -1);
		}), j(ne), j(te);
		var oe = z(te, 2), se = z(I(oe), 2), ce = I(se), le = (e) => {
			var n = Ec(), r = I(n), i = z(I(r));
			q(i, 21, () => Object.entries(t.status.last_curriculum), ([e, t]) => e, (e, t) => {
				var n = /* @__PURE__ */ M(() => m(V(t), 2));
				let r = () => V(n)[0], i = () => V(n)[1];
				var a = Tc(), o = I(a), s = R(o, !0), c = R(z(o), !0);
				j(a), B((e) => {
					G(s, r()), G(c, e);
				}, [() => $s(i())]), W(e, a);
			}), j(i), j(r), j(n), W(e, n);
		}, ue = /* @__PURE__ */ M(() => Object.keys(t.status.last_curriculum).length > 0), de = (e) => {
			W(e, Dc());
		};
		K(ce, (e) => {
			V(ue) ? e(le) : e(de, -1);
		}), j(se), j(oe), B((e, n) => {
			J(f, 1, di(t.status.lock_held ? "dot busy" : "dot ok")), G(h, e), G(_, t.status.pending), G(y, t.status.done), J(b, 1, di(t.status.failed > 0 ? "chip err" : "chip")), G(x, t.status.failed), G(S, `last run ${n ?? ""}`);
		}, [() => r(t.status), () => $s(t.status.last_run)]), W(e, n);
	};
	K(d, (e) => {
		t.status ? n() ? e(p, 1) : e(h, -1) : e(f);
	}), W(e, u), Ge();
}
//#endregion
//#region src/components/Skeleton.svelte
var jc = /* @__PURE__ */ U("<span class=\"skeleton\" aria-hidden=\"true\"></span>");
function Mc(e, t) {
	let n = X(t, "width", 3, "100%"), r = X(t, "height", 3, "1em"), i = X(t, "radius", 3, "var(--r-sm)");
	var a = jc();
	let o;
	B(() => o = vi(a, "", o, {
		width: n(),
		height: r(),
		"border-radius": i()
	})), W(e, a);
}
//#endregion
//#region src/lib/chart.ts
function Nc(e, t, n) {
	return t <= 0 ? n : n * (1 - Math.min(Math.max(e / t, 0), 1));
}
var Pc = [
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
function Fc(e) {
	let [, t, n] = e.split("-"), r = Pc[Number(t) - 1] ?? t;
	return `${Number(n)} ${r}`;
}
function Ic(e) {
	return e.reduce((e, t) => e + t.count, 0);
}
function Lc(e, t) {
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
var Rc = /* @__PURE__ */ U("<div class=\"chart__empty\">No activity in this window</div>"), zc = /* @__PURE__ */ U("<span> </span>"), Bc = /* @__PURE__ */ Nr("<line x1=\"0\" vector-effect=\"non-scaling-stroke\"></line>"), Vc = /* @__PURE__ */ Nr("<rect><title> </title></rect>"), Hc = /* @__PURE__ */ U("<div class=\"chart__xaxis\"><span> </span> <!> <span> </span></div>"), Uc = /* @__PURE__ */ U("<div class=\"chart__plot\"><div class=\"chart__yaxis\"></div> <svg class=\"chart__svg\" preserveAspectRatio=\"none\" width=\"100%\"><!><!></svg></div> <!>", 1), Wc = /* @__PURE__ */ U("<li><span class=\"chart__swatch\"></span> <strong> </strong></li>"), Gc = /* @__PURE__ */ U("<figure class=\"chart\" role=\"img\"><figcaption class=\"chart__title\"> </figcaption> <!> <ul class=\"chart__legend\"></ul></figure>");
function Kc(e, t) {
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
	}), c = /* @__PURE__ */ M(() => t.series.some((e) => Ic(e.points) > 0)), l = /* @__PURE__ */ M(() => t.series.map((e) => `${e.label} ${Ic(e.points)}`).join(", ")), u = /* @__PURE__ */ M(() => Lc(V(s), 4)), d = /* @__PURE__ */ M(() => V(u).at(-1) ?? 1), f = /* @__PURE__ */ M(() => [...V(u)].reverse()), p = /* @__PURE__ */ M(() => {
		if (V(a).length === 0) return null;
		let e = Fc(V(a)[0]), t = Fc(V(a)[V(a).length - 1]);
		if (V(a).length <= 2) return {
			first: e,
			middle: null,
			last: t
		};
		let n = Math.floor((V(a).length - 1) / 2);
		return {
			first: e,
			middle: Fc(V(a)[n]),
			last: t
		};
	}), m = /* @__PURE__ */ M(() => V(a).map((e, i) => {
		if (r()) {
			let r = 0;
			return {
				day: e,
				segments: t.series.map((t) => {
					let a = t.points[i]?.count ?? 0, o = Nc(r + a, V(d), n()), s = Nc(r, V(d), n());
					return r += a, {
						x: i * 10 + 1,
						y: o,
						width: 8,
						height: Math.max(s - o, 0),
						tone: t.tone,
						label: `${Fc(e)}: ${a}`
					};
				})
			};
		}
		let a = 8 / Math.max(t.series.length, 1);
		return {
			day: e,
			segments: t.series.map((t, r) => {
				let o = t.points[i]?.count ?? 0, s = Nc(o, V(d), n());
				return {
					x: i * 10 + 1 + r * a,
					y: s,
					width: a,
					height: Math.max(n() - s, 0),
					tone: t.tone,
					label: `${Fc(e)}: ${o}`
				};
			})
		};
	}));
	var h = Gc(), g = I(h), _ = R(g, !0), v = z(g, 2), y = (e) => {
		W(e, Rc());
	}, b = (e) => {
		var t = Uc(), r = L(t), a = I(r);
		q(a, 20, () => V(f), (e) => e, (e, t) => {
			var n = zc(), r = R(n, !0);
			B((e) => G(r, e), [() => Math.round(t)]), W(e, n);
		}), j(a);
		var s = z(a, 2), c = I(s);
		q(c, 16, () => V(u), (e) => e, (e, t) => {
			var r = Bc();
			B((e, n) => {
				Y(r, "x2", V(o)), Y(r, "y1", e), Y(r, "y2", n), J(r, 0, di(t === 0 ? "chart__baseline" : "chart__gridline"));
			}, [() => Nc(t, V(d), n()), () => Nc(t, V(d), n())]), W(e, r);
		}), q(z(c), 17, () => V(m), (e) => e.day, (e, t) => {
			var n = Fr();
			q(L(n), 17, () => V(t).segments, Yr, (e, t) => {
				var n = Fr(), r = L(n), a = (e) => {
					var n = Vc(), r = R(I(n), !0);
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
			var t = Hc(), n = I(t), r = R(n, !0), i = z(n, 2), a = (e) => {
				var t = zc(), n = R(t, !0);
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
		var n = Wc(), r = I(n);
		let a;
		var o = z(r), s = R(z(o), !0);
		j(n), B((e) => {
			a = vi(r, "", a, { background: i[V(t).tone] }), G(o, `${V(t).label ?? ""} `), G(s, e);
		}, [() => Ic(V(t).points)]), W(e, n);
	}), j(x), j(h), B(() => {
		Y(h, "aria-label", `${t.title}: ${V(l)}`), G(_, t.title);
	}), W(e, h), Ge();
}
//#endregion
//#region src/components/charts/LineChart.svelte
var qc = /* @__PURE__ */ U("<div class=\"chart__empty\">No activity in this window</div>"), Jc = /* @__PURE__ */ U("<span> </span>"), Yc = /* @__PURE__ */ Nr("<line x1=\"0\" vector-effect=\"non-scaling-stroke\"></line>"), Xc = /* @__PURE__ */ Nr("<circle r=\"1.6\"><title> </title></circle>"), Zc = /* @__PURE__ */ Nr("<polyline fill=\"none\" stroke-width=\"1.5\" vector-effect=\"non-scaling-stroke\"></polyline><!>", 1), Qc = /* @__PURE__ */ U("<div class=\"chart__xaxis\"><span> </span> <!> <span> </span></div>"), $c = /* @__PURE__ */ U("<div class=\"chart__plot\"><div class=\"chart__yaxis\"></div> <svg class=\"chart__svg\" preserveAspectRatio=\"none\" width=\"100%\"><!><!></svg></div> <!>", 1), el = /* @__PURE__ */ U("<li><span class=\"chart__swatch\"></span> <strong> </strong></li>"), tl = /* @__PURE__ */ U("<figure class=\"chart\" role=\"img\"><figcaption class=\"chart__title\"> </figcaption> <!> <ul class=\"chart__legend\"></ul></figure>");
function nl(e, t) {
	We(t, !0);
	let n = X(t, "height", 3, 120), r = {
		accent: "var(--accent)",
		ok: "var(--ok)",
		warn: "var(--warn)",
		err: "var(--err)",
		muted: "var(--muted)"
	}, i = /* @__PURE__ */ M(() => t.series[0]?.points.map((e) => e.day) ?? []), a = /* @__PURE__ */ M(() => Math.max(V(i).length * 10, 10)), o = /* @__PURE__ */ M(() => Math.max(0, ...t.series.flatMap((e) => e.points.map((e) => e.count)))), s = /* @__PURE__ */ M(() => t.series.some((e) => Ic(e.points) > 0)), c = /* @__PURE__ */ M(() => t.series.map((e) => `${e.label} ${Ic(e.points)}`).join(", ")), l = /* @__PURE__ */ M(() => Lc(V(o), 4)), u = /* @__PURE__ */ M(() => V(l).at(-1) ?? 1), d = /* @__PURE__ */ M(() => [...V(l)].reverse()), f = /* @__PURE__ */ M(() => {
		if (V(i).length === 0) return null;
		let e = Fc(V(i)[0]), t = Fc(V(i)[V(i).length - 1]);
		if (V(i).length <= 2) return {
			first: e,
			middle: null,
			last: t
		};
		let n = Math.floor((V(i).length - 1) / 2);
		return {
			first: e,
			middle: Fc(V(i)[n]),
			last: t
		};
	}), p = /* @__PURE__ */ M(() => t.series.map((e) => {
		let t = e.points.map((e, t) => ({
			x: t * 10 + 5,
			y: Nc(e.count, V(u), n()),
			label: `${Fc(e.day)}: ${e.count}`
		}));
		return {
			label: e.label,
			tone: e.tone,
			points: t,
			polyline: t.map((e) => `${e.x},${e.y}`).join(" ")
		};
	}));
	var m = tl(), h = I(m), g = R(h, !0), _ = z(h, 2), v = (e) => {
		W(e, qc());
	}, y = (e) => {
		var t = $c(), i = L(t), o = I(i);
		q(o, 20, () => V(d), (e) => e, (e, t) => {
			var n = Jc(), r = R(n, !0);
			B((e) => G(r, e), [() => Math.round(t)]), W(e, n);
		}), j(o);
		var s = z(o, 2), c = I(s);
		q(c, 16, () => V(l), (e) => e, (e, t) => {
			var r = Yc();
			B((e, n) => {
				Y(r, "x2", V(a)), Y(r, "y1", e), Y(r, "y2", n), J(r, 0, di(t === 0 ? "chart__baseline" : "chart__gridline"));
			}, [() => Nc(t, V(u), n()), () => Nc(t, V(u), n())]), W(e, r);
		}), q(z(c), 17, () => V(p), (e) => e.label, (e, t) => {
			var n = Zc(), i = L(n);
			q(z(i), 17, () => V(t).points, Yr, (e, n) => {
				var i = Xc(), a = R(I(i), !0);
				j(i), B(() => {
					Y(i, "cx", V(n).x), Y(i, "cy", V(n).y), Y(i, "fill", r[V(t).tone]), G(a, V(n).label);
				}), W(e, i);
			}), B(() => {
				Y(i, "points", V(t).polyline), Y(i, "stroke", r[V(t).tone]);
			}), W(e, n);
		}), j(s), j(i);
		var m = z(i, 2), h = (e) => {
			var t = Qc(), n = I(t), r = R(n, !0), i = z(n, 2), a = (e) => {
				var t = Jc(), n = R(t, !0);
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
		var n = el(), i = I(n);
		let a;
		var o = z(i), s = R(z(o), !0);
		j(n), B((e) => {
			a = vi(i, "", a, { background: r[V(t).tone] }), G(o, `${V(t).label ?? ""} `), G(s, e);
		}, [() => Ic(V(t).points)]), W(e, n);
	}), j(b), j(m), B(() => {
		Y(m, "aria-label", `${t.title}: ${V(c)}`), G(g, t.title);
	}), W(e, m), Ge();
}
//#endregion
//#region src/panes/Overview.svelte
var rl = (e, t = d) => {
	var n = Fr(), r = L(n), i = (e) => {
		Mc(e, {
			width: "3ch",
			height: "1.6em"
		});
	}, a = (e) => {
		var n = il(), r = R(n, !0);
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
}, il = /* @__PURE__ */ U("<span class=\"chip err stage__err svelte-1b89y0\"> </span>"), al = /* @__PURE__ */ U("<p class=\"notice error\"> </p>"), ol = /* @__PURE__ */ U("<div class=\"grid\"><!> <!> <!></div>"), sl = /* @__PURE__ */ U("<p class=\"meta\"> </p>"), cl = /* @__PURE__ */ U("<div class=\"grid\"><!> <!> <div class=\"history__proposals svelte-1b89y0\"><!> <!></div></div>"), ll = /* @__PURE__ */ U("<p class=\"muted\">Loading the worker state.</p>"), ul = /* @__PURE__ */ U("<!> <p class=\"meta\">Full history and the curriculum plan live in the Loop pane.</p>", 1), dl = /* @__PURE__ */ U("<p class=\"muted\">Loading the provider state.</p>"), fl = /* @__PURE__ */ U("<div class=\"empty\"><strong>No world is configured.</strong> Run <code>sil init</code> to write config.yaml and the first world.</div>"), pl = /* @__PURE__ */ U("<p class=\"meta\"><span></span> </p>"), ml = /* @__PURE__ */ U("<li><div class=\"row__title\"><span class=\"grow\"> </span> <span class=\"badge\"> </span></div> <p class=\"meta\"><span></span> </p> <!></li>"), hl = /* @__PURE__ */ U("<ul class=\"list\"></ul>"), gl = /* @__PURE__ */ U("<dl class=\"kv svelte-1b89y0\"><dt>Config</dt> <dd class=\"svelte-1b89y0\"> </dd> <dt>Models</dt> <dd class=\"svelte-1b89y0\"> </dd> <dt>State</dt> <dd class=\"svelte-1b89y0\"> </dd> <dt>Plugin</dt> <dd class=\"svelte-1b89y0\"> </dd></dl>"), _l = /* @__PURE__ */ U("<p class=\"muted\">Loading the paths.</p>"), vl = /* @__PURE__ */ U("<div class=\"toolbar\"><button>Refresh</button> <button class=\"primary\">Run worker</button> <button>Run curriculum</button> <span class=\"toolbar__spacer\"></span> <span class=\"meta\"> </span></div> <section class=\"loopband svelte-1b89y0\" aria-label=\"Loop stages\"><ol class=\"loopband__track svelte-1b89y0\"><li class=\"stage svelte-1b89y0\"><a class=\"stage__link svelte-1b89y0\" href=\"#/queue\"><span class=\"stage__value svelte-1b89y0\"><!></span> <span class=\"stage__label svelte-1b89y0\">Sessions waiting</span> <span class=\"stage__hint svelte-1b89y0\">Queued by the hook</span></a></li> <li class=\"stage svelte-1b89y0\"><a class=\"stage__link svelte-1b89y0\" href=\"#/reflections\"><span class=\"stage__value svelte-1b89y0\"><!></span> <span class=\"stage__label svelte-1b89y0\">Reflections</span> <span class=\"stage__hint svelte-1b89y0\"> </span></a></li> <li class=\"stage svelte-1b89y0\"><a class=\"stage__link svelte-1b89y0\" href=\"#/loop\"><span class=\"stage__value svelte-1b89y0\"><!></span> <span class=\"stage__label svelte-1b89y0\">Patterns ready</span> <span class=\"stage__hint svelte-1b89y0\"> </span></a></li> <li><a class=\"stage__link svelte-1b89y0\"><span class=\"stage__value svelte-1b89y0\"><!></span> <span class=\"stage__label svelte-1b89y0\">Waiting for review</span> <span class=\"stage__hint svelte-1b89y0\"> </span></a></li> <li class=\"stage svelte-1b89y0\"><a class=\"stage__link svelte-1b89y0\" href=\"#/artifacts\"><span class=\"stage__value svelte-1b89y0\"><!></span> <span class=\"stage__label svelte-1b89y0\">Live artifacts</span> <span class=\"stage__hint svelte-1b89y0\">Accepted and tracked</span></a></li></ol> <div class=\"loopband__return svelte-1b89y0\"><span class=\"svelte-1b89y0\"><!> </span></div></section> <!> <section class=\"history-section svelte-1b89y0\" aria-label=\"Last 30 days\"><div class=\"section-title\"></div> <!></section> <div class=\"grid\"><section class=\"panel\"><div class=\"panel__head\"><h3>Worker</h3></div> <div class=\"panel__body\"><!></div></section> <section class=\"panel\"><div class=\"panel__head\"><h3>Providers</h3> <span class=\"spacer\"></span> <span class=\"badge\"> </span></div> <div class=\"panel__body\"><!></div></section> <section class=\"panel\"><div class=\"panel__head\"><h3>This install</h3></div> <div class=\"panel__body\"><!></div></section></div>", 1), yl = {
	hash: "svelte-1b89y0",
	code: ".loopband.svelte-1b89y0 {margin-bottom:1.6rem;}.loopband__track.svelte-1b89y0 {display:grid;grid-template-columns:repeat(auto-fit, minmax(9.5rem, 1fr));margin:0;padding:0;list-style:none;border:1px solid var(--border);border-radius:var(--r-lg);background:var(--surface);overflow:hidden;}.stage.svelte-1b89y0 + .stage:where(.svelte-1b89y0) {border-left:1px solid var(--border);}.stage__link.svelte-1b89y0 {display:flex;flex-direction:column;gap:0.1rem;height:100%;padding:0.85rem 0.95rem 0.95rem;color:inherit;text-decoration:none;}.stage__link.svelte-1b89y0:hover {background:var(--panel);}.stage__value.svelte-1b89y0 {display:flex;align-items:center;font-size:var(--fs-xl);font-weight:600;line-height:1.1;letter-spacing:-0.03em;font-variant-numeric:tabular-nums;}.stage__err.svelte-1b89y0 {max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:var(--fs-xs);font-weight:500;}.stage__label.svelte-1b89y0 {font-size:var(--fs-sm);font-weight:500;}.stage__hint.svelte-1b89y0 {font-size:var(--fs-xs);color:var(--muted);}\n\n  /* The review stage is the only place a human is required, so it is the only\n     stage that gets tinted, and only while it holds work. */.stage.is-gate.svelte-1b89y0 {background:var(--accent-soft);}.stage.is-gate.svelte-1b89y0 .stage__value:where(.svelte-1b89y0),\n  .stage.is-gate.svelte-1b89y0 .stage__label:where(.svelte-1b89y0) {color:var(--accent);}\n\n  /* Draws the return path of the loop: accepted lessons go back into the next\n     session, which is what makes this a loop and not a funnel. */.loopband__return.svelte-1b89y0 {position:relative;height:2rem;margin:0 2rem;border:1px solid var(--border);border-top:none;border-radius:0 0 var(--r-lg) var(--r-lg);}.loopband__return.svelte-1b89y0 span:where(.svelte-1b89y0) {position:absolute;left:50%;bottom:-0.65rem;transform:translateX(-50%);display:flex;align-items:center;gap:0.3rem;padding:0 0.6rem;background:var(--bg);color:var(--muted);font-size:var(--fs-xs);white-space:nowrap;}.history-section.svelte-1b89y0 {margin-bottom:1.6rem;}.history__proposals.svelte-1b89y0 {display:flex;flex-direction:column;gap:0.4rem;}.kv.svelte-1b89y0 dd:where(.svelte-1b89y0) {overflow-wrap:anywhere;}"
};
function bl(e, t) {
	We(t, !0), si(e, yl);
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
			y("lessons.inbox", { world: e })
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
	function ne(e) {
		return Ls(e.status === "ok" ? e.value : null, 500);
	}
	let D = /* @__PURE__ */ M(() => V(r) ? Object.entries(V(r).providers).map(([e, t]) => {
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
	var re = vl(), ie = L(re), ae = I(ie), oe = z(ae, 2), se = z(oe, 2), ce = R(z(se, 4));
	j(ie);
	var le = z(ie, 2), ue = I(le), de = I(ue), fe = I(de), pe = I(fe);
	rl(I(pe), () => V(i)), j(pe), we(4), j(fe), j(de);
	var me = z(de, 2), he = I(me), ge = I(he);
	rl(I(ge), () => V(a)), j(ge);
	var _e = R(z(ge, 4), !0);
	j(he), j(me);
	var ve = z(me, 2), ye = I(ve), O = I(ye);
	rl(I(O), () => V(o)), j(O);
	var be = R(z(O, 4), !0);
	j(ye), j(ve);
	var k = z(ve, 2);
	let xe;
	var A = I(k), Se = I(A);
	rl(I(Se), () => V(E)), j(Se);
	var Ce = R(z(Se, 4), !0);
	j(A), j(k);
	var Te = z(k, 2), Ee = I(Te), De = I(Ee);
	rl(I(De), () => V(c)), j(De), we(4), j(Ee), j(Te), j(ue);
	var Oe = z(ue, 2), ke = I(Oe), Ae = I(ke);
	rl(Ae, () => V(l));
	var je = z(Ae);
	j(ke), j(Oe), j(le);
	var Me = z(le, 2), Ne = (e) => {
		var t = al(), n = R(t);
		B(() => G(n, `Could not read the health report: ${V(h) ?? ""}. Check that the loop is installed and that config.yaml exists.`)), W(e, t);
	};
	K(Me, (e) => {
		V(h) && e(Ne);
	});
	var Pe = z(Me, 2), Fe = I(Pe);
	Fe.textContent = "Last 30 days";
	var Ie = z(Fe, 2), Le = (e) => {
		var t = ol(), n = I(t);
		Mc(n, { height: "120px" });
		var r = z(n, 2);
		Mc(r, { height: "120px" }), Mc(z(r, 2), { height: "120px" }), j(t), W(e, t);
	}, Re = (e) => {
		var t = al(), n = R(t);
		B(() => G(n, `Could not load the history charts: ${V(_).error ?? ""}`)), W(e, t);
	}, ze = (e) => {
		var t = cl(), n = I(t);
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
			Kc(n, {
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
			nl(r, {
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
			nl(a, {
				title: "Proposals",
				get series() {
					return V(e);
				}
			});
		}
		var o = z(a, 2), s = (e) => {
			var t = sl(), n = R(t, !0);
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
		W(e, ll());
	}, qe = (e) => {
		var t = al(), n = R(t, !0);
		B(() => G(n, V(r).worker.error)), W(e, t);
	}, Je = (e) => {
		var t = ul();
		Ac(L(t), {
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
		W(e, dl());
	}, tt = (e) => {
		W(e, fl());
	}, nt = (e) => {
		var t = hl();
		q(t, 21, () => V(D), (e) => e.world, (e, t) => {
			var n = ml(), i = I(n), a = I(i), o = R(a, !0), s = R(z(a, 2), !0);
			j(i);
			var c = z(i, 2), l = I(c), u = z(l, 1, !0);
			j(c);
			var d = z(c, 2), f = (e) => {
				let n = /* @__PURE__ */ M(() => V(r).sync[V(t).world]);
				var i = pl(), a = I(i), o = z(a);
				j(i), B(() => {
					J(a, 1, `dot ${V(n).problems.length > 0 ? "err" : "ok"}`, "svelte-1b89y0"), G(o, `Sync: ${V(n).line ?? ""}`);
				}), W(e, i);
			}, p = /* @__PURE__ */ M(() => V(r).sync && Object.hasOwn(V(r).sync, V(t).world));
			K(d, (e) => {
				V(p) && e(f);
			}), j(n), B(() => {
				G(o, V(t).world), G(s, V(t).endpoint), J(l, 1, `dot ${V(t).dot}`, "svelte-1b89y0"), G(u, V(t).text);
			}), W(e, n);
		}), j(t), W(e, t);
	};
	K($e, (e) => {
		V(r) ? V(D).length === 0 ? e(tt, 1) : e(nt, -1) : e(et);
	}), j(Qe), j(Ye);
	var rt = z(Ye, 2), it = z(I(rt), 2), at = I(it), ot = (e) => {
		var t = gl(), n = z(I(t), 2), i = R(n, !0), a = z(n, 4), o = R(a, !0), s = z(a, 4), c = R(s, !0), l = R(z(s, 4), !0);
		j(t), B(() => {
			G(i, V(r).config_file), G(o, V(r).llm_file), G(c, V(r).state_dir), G(l, V(r).plugin_root);
		}), W(e, t);
	}, st = (e) => {
		W(e, _l());
	};
	K(at, (e) => {
		V(r) ? e(ot) : e(st, -1);
	}), j(it), j(rt), j(Be), B((e, t, n, r, i, a) => {
		ae.disabled = V(g), G(ce, `Read ${e ?? ""}`), G(_e, t), G(be, n), xe = J(k, 1, "stage svelte-1b89y0", null, xe, { "is-gate": V(E).status === "ok" && V(E).value > 0 }), Y(A, "href", r), G(Ce, i), G(je, ` ${V(l).status === "ok" && V(l).value === 1 ? "lesson" : "lessons"} queued for your next session`), G(Ze, a);
	}, [
		() => $s(V(m)),
		() => ne(V(a)),
		() => Is(V(u)),
		() => Ns(),
		() => te(V(s), V(d)),
		() => tc(V(r) ? V(r).worlds.length : 0, "world")
	]), H("click", ae, S), H("click", oe, w), H("click", se, T), W(e, re), Ge();
}
wr(["click"]);
//#endregion
//#region src/components/Drawer.svelte
var xl = /* @__PURE__ */ U("<div><div class=\"drawer-scrim\" aria-hidden=\"true\"></div> <div class=\"drawer\" role=\"dialog\" aria-modal=\"true\" tabindex=\"-1\"><header class=\"drawer__head\"><h2> </h2> <button class=\"ghost\" aria-label=\"Close\">Close</button></header> <div class=\"drawer__body\"><!></div></div></div>");
function Sl(e, t) {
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
		var n = xl(), a = I(n), c = z(a, 2);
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
function Cl(e) {
	return e === "failed" ? "error-text" : "muted";
}
//#endregion
//#region src/components/QueueBucket.svelte
var wl = /* @__PURE__ */ U("<button class=\"small\"> </button>"), Tl = /* @__PURE__ */ U("<button class=\"small\">Clear</button>"), El = /* @__PURE__ */ U("<div class=\"empty\"><strong> </strong> </div>"), Dl = /* @__PURE__ */ U("<div> </div>"), Ol = /* @__PURE__ */ U("<div class=\"queue-row-actions\"><button class=\"small\">Skip session</button></div>"), kl = /* @__PURE__ */ U("<li><button class=\"queue-row\" type=\"button\"><div class=\"row__title\"><span class=\"mono\"> </span> <span class=\"chip\"> </span></div> <div class=\"queue-entry-cwd muted\"> </div> <div class=\"meta\"><span> </span> <span> </span> <span> </span></div> <!></button> <!></li>"), Al = /* @__PURE__ */ U("<ul class=\"list scroll-list queue-list\"></ul>"), jl = /* @__PURE__ */ U("<div class=\"panel\"><div class=\"panel__head\"><h3> </h3> <span><strong> </strong></span> <span class=\"spacer\"></span> <!> <!></div> <div class=\"panel__body\"><!></div></div>");
function Ml(e, t) {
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
	var s = jl(), c = I(s), l = I(c), u = R(l, !0), d = z(l, 2), f = R(I(d), !0);
	j(d);
	var p = z(d, 4), m = (e) => {
		var n = wl(), i = R(n);
		B(() => G(i, `Show hidden (${r() ?? ""})`)), H("click", n, function(...e) {
			t.onShowHidden?.apply(this, e);
		}), W(e, n);
	};
	K(p, (e) => {
		r() > 0 && e(m);
	});
	var h = z(p, 2), g = (e) => {
		var n = Tl();
		B(() => n.disabled = t.entries.length === 0), H("click", n, function(...e) {
			t.onClear?.apply(this, e);
		}), W(e, n);
	};
	K(h, (e) => {
		t.onClear && e(g);
	}), j(c);
	var _ = z(c, 2), v = I(_), y = (e) => {
		var t = El(), n = I(t), r = R(n, !0), i = z(n);
		j(t), B(() => {
			G(r, V(o).title), G(i, ` ${V(o).body ?? ""}`);
		}), W(e, t);
	}, b = (e) => {
		var r = Al();
		q(r, 21, () => t.entries, (e) => e.session_id, (e, r) => {
			var i = kl(), a = I(i), o = I(a), s = I(o), c = R(s, !0), l = R(z(s, 2), !0);
			j(o);
			var u = z(o, 2), d = R(u, !0), f = z(u, 2), p = I(f), m = R(p, !0), h = z(p, 2), g = R(h, !0), _ = R(z(h, 2));
			j(f);
			var v = z(f, 2), y = (e) => {
				var n = Dl(), i = R(n, !0);
				B((e) => {
					J(n, 1, e), G(i, V(r).result);
				}, [() => di(Cl(t.name))]), W(e, n);
			};
			K(v, (e) => {
				V(r).result && e(y);
			}), j(a);
			var b = z(a, 2), x = (e) => {
				var n = Ol();
				H("click", R(n), () => t.onSkip?.(V(r).session_id)), W(e, n);
			};
			K(b, (e) => {
				n() && e(x);
			}), j(i), B((e, t, n) => {
				G(c, V(r).session_id), G(l, V(r).world), G(d, V(r).cwd), G(m, e), G(g, t), G(_, `last stop ${n ?? ""}`);
			}, [
				() => tc(V(r).stops, "stop"),
				() => tc(V(r).tool_uses, "tool use"),
				() => $s(V(r).last_stop)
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
var Nl = /* @__PURE__ */ U("<p class=\"error-text queue-status-error\"> </p>"), Pl = /* @__PURE__ */ U("<p class=\"error-text\"> </p>"), Fl = /* @__PURE__ */ U("<p class=\"muted\">Loading session preview.</p>"), Il = /* @__PURE__ */ U("<p class=\"muted\">No reflection links found.</p>"), Ll = /* @__PURE__ */ U("<li><a class=\"mono\"> </a></li>"), Rl = /* @__PURE__ */ U("<ul class=\"list\"></ul>"), zl = /* @__PURE__ */ U("<p class=\"muted\"> </p>"), Bl = /* @__PURE__ */ U("<p class=\"muted\">No transcript messages found.</p>"), Vl = /* @__PURE__ */ U("<span> </span>"), Hl = /* @__PURE__ */ U("<li><div class=\"meta\"><span class=\"chip\"> </span> <!></div> <pre> </pre></li>"), Ul = /* @__PURE__ */ U("<ul class=\"list transcript-list\"></ul>"), Wl = /* @__PURE__ */ U("<dl class=\"kv queue-detail\"><dt>Session id</dt><dd> </dd> <dt>World</dt><dd> </dd> <dt>Directory</dt><dd> </dd> <dt>Stops</dt><dd> </dd> <dt>Tool uses</dt><dd> </dd> <dt>Attempts</dt><dd> </dd> <dt>First stop</dt><dd> </dd> <dt>Last stop</dt><dd> </dd> <dt>Result</dt><dd> </dd></dl> <section class=\"queue-preview-section\"><h3>Reflections</h3> <!></section> <section class=\"queue-preview-section\"><h3>Transcript excerpt</h3> <!></section>", 1), Gl = /* @__PURE__ */ U("<p class=\"muted\">Choose a queue entry to inspect it.</p>"), Kl = /* @__PURE__ */ U("<div class=\"toolbar queue-toolbar\"><span class=\"toolbar__spacer\"></span> <span class=\"queue-updated\"> </span></div> <div class=\"card\"><!> <!></div> <!> <!> <div class=\"grid\"><!> <!></div> <!>", 1);
function ql(e, t) {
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
	var C = Kl(), w = L(C), T = R(z(I(w), 2));
	j(w);
	var E = z(w, 2), ee = I(E);
	Ac(ee, {
		get status() {
			return V(r);
		},
		compact: !0
	});
	var te = z(ee, 2), ne = (e) => {
		var t = Nl(), n = R(t);
		B(() => G(n, `Could not load worker status: ${V(i) ?? ""}`)), W(e, t);
	};
	K(te, (e) => {
		V(i) && e(ne);
	}), j(E);
	var D = z(E, 2), re = (e) => {
		var t = Pl(), n = R(t);
		B(() => G(n, `Could not load queue: ${V(o) ?? ""}`)), W(e, t);
	};
	K(D, (e) => {
		V(o) && e(re);
	});
	var ie = z(D, 2);
	Ml(ie, {
		name: "pending",
		get entries() {
			return V(a).pending;
		},
		skippable: !0,
		onSkip: y,
		onOpen: S
	});
	var ae = z(ie, 2), oe = I(ae);
	Ml(oe, {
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
	}), Ml(z(oe, 2), {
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
	}), j(ae), Sl(z(ae, 2), {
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
				W(e, Fl());
			}, a = (e) => {
				var t = Pl(), n = R(t);
				B(() => G(n, `Could not load this session: ${V(m) ?? ""}`)), W(e, t);
			}, o = (e) => {
				var t = Wl(), n = L(t), r = z(I(n)), i = R(r, !0), a = z(r, 3), o = R(a, !0), s = z(a, 3), c = R(s, !0), l = z(s, 3), u = R(l, !0), d = z(l, 3), p = R(d, !0), m = z(d, 3), h = R(m, !0), g = z(m, 3), _ = R(g, !0), v = z(g, 3), y = R(v, !0), b = R(z(v, 3), !0);
				j(n);
				var x = z(n, 2), S = z(I(x), 2), C = (e) => {
					W(e, Il());
				}, w = (e) => {
					var t = Rl();
					q(t, 20, () => V(f).reflection_ids, (e) => e, (e, t) => {
						var n = Ll(), r = I(n), i = R(r, !0);
						j(n), B(() => {
							Y(r, "href", `#/reflections/${t}`), G(i, t);
						}), W(e, n);
					}), j(t), W(e, t);
				};
				K(S, (e) => {
					V(f).reflection_ids.length === 0 ? e(C) : e(w, -1);
				}), j(x);
				var T = z(x, 2), E = z(I(T), 2), ee = (e) => {
					var t = zl(), n = R(t, !0);
					B(() => G(n, V(f).transcript_reason ?? "Transcript unavailable.")), W(e, t);
				}, te = (e) => {
					W(e, Bl());
				}, ne = (e) => {
					var t = Ul();
					q(t, 23, () => V(f).transcript, (e, t) => `${e.ts ?? t}:${e.role}`, (e, t) => {
						var n = Hl(), r = I(n), i = I(r), a = R(i, !0), o = z(i, 2), s = (e) => {
							var n = Vl(), r = R(n, !0);
							B((e) => G(r, e), [() => $s(V(t).ts)]), W(e, n);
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
					V(f).transcript === null ? e(ee) : V(f).transcript.length === 0 ? e(te, 1) : e(ne, -1);
				}), j(T), B((e, t) => {
					G(i, V(f).entry.session_id), G(o, V(f).entry.world), G(c, V(f).entry.cwd), G(u, V(f).entry.stops), G(p, V(f).entry.tool_uses), G(h, V(f).entry.attempts), G(_, e), G(y, t), G(b, V(f).entry.result ?? "None");
				}, [() => $s(V(f).entry.first_stop), () => $s(V(f).entry.last_stop)]), W(e, t);
			}, s = (e) => {
				W(e, Gl());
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
var Jl = [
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
], Yl = 864e5;
function Xl(e) {
	return `${e.getFullYear()}-${String(e.getMonth() + 1).padStart(2, "0")}-${String(e.getDate()).padStart(2, "0")}`;
}
function Zl(e, t, n) {
	return e === Xl(n) ? "Today" : e === Xl(/* @__PURE__ */ new Date(n.getTime() - Yl)) ? "Yesterday" : `${t.getDate()} ${Jl[t.getMonth()]}`;
}
function Ql(e, t = /* @__PURE__ */ new Date()) {
	let n = [], r = /* @__PURE__ */ new Map(), i = /* @__PURE__ */ new Map();
	for (let t of e) {
		let e = new Date(t.created), a = Number.isNaN(e.getTime()) ? "unknown" : Xl(e);
		r.has(a) || (r.set(a, []), n.push(a), i.set(a, e)), r.get(a).push(t);
	}
	return n.map((e) => ({
		day: e,
		label: e === "unknown" ? "Unknown date" : Zl(e, i.get(e), t),
		items: r.get(e)
	}));
}
function $l(e) {
	return e.created_at ?? e.created;
}
function eu(e) {
	let t = /* @__PURE__ */ new Map();
	for (let n of e) t.set(n.pattern, (t.get(n.pattern) ?? 0) + 1);
	return [...t.entries()].map(([e, t]) => ({
		pattern: e,
		count: t
	})).sort((e, t) => t.count - e.count || e.pattern.localeCompare(t.pattern));
}
function tu(e, t) {
	return new Set(eu(e).slice(0, t).map((e) => e.pattern));
}
var nu = "Other patterns", ru = {
	staged: "Staged",
	promoted: "Accepted",
	rejected: "Rejected",
	retired: "Retired"
};
function iu(e, t, n, r = []) {
	let i = r.find((t) => t.pattern === e);
	if (i) return i.status === "retired" ? "Retirement staged" : "Staged";
	let a = t.find((t) => t.pattern === e);
	if (a) return ru[a.status] ?? a.status;
	let o = n.find((t) => t.pattern === e);
	return !o || o.action === "below-threshold" ? "Below threshold" : "No proposal yet";
}
function au(e, t, n, r, i = []) {
	let a = eu(e), o = a.slice(0, r), s = a.slice(r), c = o.map((e) => ({
		source: e.pattern,
		target: iu(e.pattern, t, n, i),
		value: e.count
	})), l = /* @__PURE__ */ new Map();
	for (let e of s) {
		let r = iu(e.pattern, t, n, i);
		l.set(r, (l.get(r) ?? 0) + e.count);
	}
	for (let [e, t] of l) c.push({
		source: nu,
		target: e,
		value: t
	});
	return c;
}
function ou(e) {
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
function su(e) {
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
function cu(e) {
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
function lu(e) {
	return (e || "").split("\n").map((e) => ({
		text: e,
		cls: e.startsWith("+") ? "add" : e.startsWith("-") ? "del" : e.startsWith("@@") ? "hunk" : ""
	}));
}
//#endregion
//#region src/components/MarkdownBody.svelte
var uu = /* @__PURE__ */ U("<pre class=\"front-matter svelte-pzu6df\"><code> </code></pre>"), du = /* @__PURE__ */ U("<h1 class=\"svelte-pzu6df\"> </h1>"), fu = /* @__PURE__ */ U("<h2 class=\"svelte-pzu6df\"> </h2>"), pu = /* @__PURE__ */ U("<h3 class=\"svelte-pzu6df\"> </h3>"), mu = /* @__PURE__ */ U("<pre class=\"svelte-pzu6df\"><code> </code></pre>"), hu = /* @__PURE__ */ U("<li> </li>"), gu = /* @__PURE__ */ U("<ul class=\"svelte-pzu6df\"></ul>"), _u = /* @__PURE__ */ U("<p class=\"svelte-pzu6df\"> </p>"), vu = /* @__PURE__ */ U("<div class=\"body-doc svelte-pzu6df\"><!> <!></div>"), yu = {
	hash: "svelte-pzu6df",
	code: "\n  /* body-doc lands inside a panel__body or a card with its own top/bottom\n     margin trim; without this, the first heading still carries its 1rem\n     top margin and looks like a gap above the content. */.body-doc.svelte-pzu6df > :where(.svelte-pzu6df):first-child {margin-top:0;}.body-doc.svelte-pzu6df > :where(.svelte-pzu6df):last-child {margin-bottom:0;}.front-matter.svelte-pzu6df {margin:0 0 1rem;padding:0.6rem 0.75rem;border:1px solid var(--border);border-radius:var(--r-md);background:var(--panel);font-family:var(--font-mono);font-size:var(--fs-sm);white-space:pre-wrap;overflow-wrap:anywhere;}"
};
function bu(e, t) {
	We(t, !0), si(e, yu);
	let n = X(t, "text", 3, ""), r = /* @__PURE__ */ M(() => su(n())), i = /* @__PURE__ */ M(() => cu(V(r).body));
	var a = vu(), o = I(a), s = (e) => {
		var t = uu(), n = R(I(t), !0);
		j(t), B(() => G(n, V(r).frontMatter)), W(e, t);
	};
	K(o, (e) => {
		V(r).frontMatter !== null && e(s);
	}), q(z(o, 2), 17, () => V(i), Yr, (e, t) => {
		var n = Fr(), r = L(n), i = (e) => {
			var n = Fr(), r = L(n), i = (e) => {
				var n = du(), r = R(n, !0);
				B(() => G(r, V(t).text)), W(e, n);
			}, a = (e) => {
				var n = fu(), r = R(n, !0);
				B(() => G(r, V(t).text)), W(e, n);
			}, o = (e) => {
				var n = pu(), r = R(n, !0);
				B(() => G(r, V(t).text)), W(e, n);
			};
			K(r, (e) => {
				V(t).level === 1 ? e(i) : V(t).level === 2 ? e(a, 1) : e(o, -1);
			}), W(e, n);
		}, a = (e) => {
			var n = mu(), r = R(I(n), !0);
			j(n), B(() => G(r, V(t).text)), W(e, n);
		}, o = (e) => {
			var n = gu();
			q(n, 21, () => V(t).items, Yr, (e, t) => {
				var n = hu(), r = R(n, !0);
				B(() => G(r, V(t))), W(e, n);
			}), j(n), W(e, n);
		}, s = (e) => {
			var n = _u(), r = R(n, !0);
			B(() => G(r, V(t).text)), W(e, n);
		};
		K(r, (e) => {
			V(t).type === "heading" ? e(i) : V(t).type === "code" ? e(a, 1) : V(t).type === "list" ? e(o, 2) : e(s, -1);
		}), W(e, n);
	}), j(a), W(e, a), Ge();
}
//#endregion
//#region src/lib/sankey.ts
function xu(e, t) {
	let n = /* @__PURE__ */ new Set();
	for (let r of e) n.add(r[t]);
	return [...n];
}
function Su(e, t, n) {
	let r = new Map(t.map((e) => [e, 0]));
	for (let t of e) r.set(t[n], (r.get(t[n]) ?? 0) + t.value);
	return r;
}
function Cu(e) {
	let t = [], n = /* @__PURE__ */ new Map();
	for (let r of e) {
		let e = `${r.source}\u0000${r.target}`, i = n.get(e);
		i ? i.value += r.value : (n.set(e, { ...r }), t.push(e));
	}
	return t.map((e) => n.get(e));
}
function wu(e, t, n, r, i, a) {
	let o = (e + r) / 2;
	return `M${e},${t} C${o},${t} ${o},${i} ${r},${i} L${r},${a} C${o},${a} ${o},${n} ${e},${n} Z`;
}
function Tu(e, t, n, r) {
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
function Eu(e, t) {
	if (e.length === 0) return {
		nodes: [],
		links: []
	};
	let n = Cu(e), r = xu(n, "source"), i = xu(n, "target"), a = Su(n, r, "source"), o = Su(n, i, "target"), s = n.reduce((e, t) => e + t.value, 0), c = (e) => Math.max(t.height - t.gap * Math.max(e - 1, 0), 0), l = s > 0 ? Math.min(c(r.length), c(i.length)) / s : 0, u = [], d = /* @__PURE__ */ new Map();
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
				path: wu(s, r, i, c, a, o),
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
var Du = /* @__PURE__ */ U("<div class=\"chart__empty\">No reflections yet</div>"), Ou = /* @__PURE__ */ Nr("<path role=\"presentation\"></path>"), ku = /* @__PURE__ */ Nr("<g role=\"presentation\"><rect class=\"sankey__hit svelte-9kndtb\"></rect><rect class=\"sankey__bar svelte-9kndtb\" role=\"button\" tabindex=\"0\"></rect><text class=\"svelte-9kndtb\"> <tspan class=\"sankey__count svelte-9kndtb\"> </tspan></text></g>"), Au = /* @__PURE__ */ U("<li class=\"svelte-9kndtb\"><span class=\"sankey__tooltip-name svelte-9kndtb\"> </span><span class=\"sankey__tooltip-num svelte-9kndtb\"> </span></li>"), ju = /* @__PURE__ */ U("<div class=\"sankey__tooltip-more svelte-9kndtb\"> </div>"), Mu = /* @__PURE__ */ U("<div class=\"sankey__tooltip-title svelte-9kndtb\"> </div> <div class=\"sankey__tooltip-meta svelte-9kndtb\"><strong class=\"svelte-9kndtb\"> </strong> <span class=\"svelte-9kndtb\"> </span></div> <div class=\"sankey__tooltip-label svelte-9kndtb\"> </div> <ul class=\"svelte-9kndtb\"></ul> <!> <div class=\"sankey__tooltip-hint svelte-9kndtb\">Click to filter the list</div>", 1), Nu = /* @__PURE__ */ U("<div class=\"sankey__tooltip-title svelte-9kndtb\"> </div> <div class=\"sankey__tooltip-sub svelte-9kndtb\"> </div> <div class=\"sankey__tooltip-meta svelte-9kndtb\"><strong class=\"svelte-9kndtb\"> </strong> <span class=\"svelte-9kndtb\"> </span></div>", 1), Pu = /* @__PURE__ */ U("<div class=\"sankey__tooltip svelte-9kndtb\" aria-hidden=\"true\"><!></div>"), Fu = /* @__PURE__ */ U("<div class=\"sankey__plot svelte-9kndtb\"><svg class=\"chart__svg sankey__svg svelte-9kndtb\" role=\"presentation\"><g><!><!></g></svg> <!></div> <p class=\"sankey__hint muted svelte-9kndtb\"> </p>", 1), Iu = /* @__PURE__ */ U("<figure class=\"chart sankey\" role=\"img\"><figcaption class=\"chart__title\">Pattern to proposal outcome</figcaption> <!></figure>"), Lu = {
	hash: "svelte-9kndtb",
	code: "\n  /* sankey */.sankey__plot.svelte-9kndtb {position:relative;}.sankey__svg.svelte-9kndtb {height:auto;font-size:12px;}.sankey__link.svelte-9kndtb {fill:var(--accent);fill-opacity:0.28;\n    /* A hairline stroke keeps a one-reflection ribbon visible. */stroke:var(--accent);stroke-opacity:0.35;stroke-width:0.75;transition:fill-opacity 0.12s ease,\n      stroke-opacity 0.12s ease;}.sankey__link.dimmed.svelte-9kndtb {fill-opacity:0.06;stroke-opacity:0.1;}.sankey__link.faded.svelte-9kndtb {fill-opacity:0.1;stroke-opacity:0.12;}.sankey__link.active.svelte-9kndtb {fill-opacity:0.55;stroke-opacity:0.8;}.sankey__hit.svelte-9kndtb {fill:transparent;cursor:pointer;}.sankey__bar.svelte-9kndtb {fill:var(--accent);cursor:pointer;transition:opacity 0.12s ease;}.sankey__node.dimmed.svelte-9kndtb .sankey__bar:where(.svelte-9kndtb) {opacity:0.3;}.sankey__bar.svelte-9kndtb:focus-visible {outline:2px solid var(--accent);outline-offset:2px;}.sankey__node.svelte-9kndtb text:where(.svelte-9kndtb) {fill:var(--fg-soft);dominant-baseline:middle;cursor:pointer;}.sankey__node.dimmed.svelte-9kndtb text:where(.svelte-9kndtb) {fill:var(--muted);}.sankey__node.hovered.svelte-9kndtb text:where(.svelte-9kndtb) {fill:var(--fg);}.sankey__count.svelte-9kndtb {fill:var(--muted);font-variant-numeric:tabular-nums;}.sankey__tooltip.svelte-9kndtb {position:absolute;z-index:5;padding:0.55rem 0.7rem;border:1px solid var(--border-strong);border-radius:var(--r-md);background:var(--surface);box-shadow:0 6px 20px rgb(0 0 0 / 0.3);font-size:var(--fs-xs);color:var(--fg-soft);pointer-events:none;}.sankey__tooltip-title.svelte-9kndtb {color:var(--fg);font-weight:600;overflow-wrap:anywhere;}.sankey__tooltip-sub.svelte-9kndtb {color:var(--muted);}.sankey__tooltip-meta.svelte-9kndtb {display:flex;gap:0.5rem;align-items:baseline;margin-top:0.3rem;font-variant-numeric:tabular-nums;}.sankey__tooltip-meta.svelte-9kndtb strong:where(.svelte-9kndtb) {color:var(--fg);}.sankey__tooltip-meta.svelte-9kndtb span:where(.svelte-9kndtb) {color:var(--muted);}.sankey__tooltip-label.svelte-9kndtb {margin-top:0.45rem;color:var(--muted);text-transform:uppercase;letter-spacing:0.04em;font-size:0.68rem;}.sankey__tooltip.svelte-9kndtb ul:where(.svelte-9kndtb) {margin:0.2rem 0 0;padding:0;list-style:none;}.sankey__tooltip.svelte-9kndtb li:where(.svelte-9kndtb) {display:flex;justify-content:space-between;gap:0.6rem;}.sankey__tooltip-name.svelte-9kndtb {min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}.sankey__tooltip-num.svelte-9kndtb {flex:none;color:var(--muted);font-variant-numeric:tabular-nums;}.sankey__tooltip-more.svelte-9kndtb,\n  .sankey__tooltip-hint.svelte-9kndtb {margin-top:0.3rem;color:var(--muted);}.sankey__hint.svelte-9kndtb {margin:0.6rem 0 0;font-size:var(--fs-xs);}"
};
function Ru(e, t) {
	We(t, !0), si(e, Lu);
	let n = X(t, "selectedPattern", 3, null), r = X(t, "selectedOutcome", 3, null), i = X(t, "height", 3, 280), a = /* @__PURE__ */ P(0), o = /* @__PURE__ */ M(() => V(a) > 0 ? V(a) : 900), s = /* @__PURE__ */ M(() => Math.max(V(o) - 240 - 170, 120));
	function c(e) {
		return e.length > 27 ? `${e.slice(0, 26)}…` : e;
	}
	let l = /* @__PURE__ */ M(() => new Set(t.flows.map((e) => e.source)).size), u = /* @__PURE__ */ M(() => new Set(t.flows.map((e) => e.target)).size), d = /* @__PURE__ */ M(() => Math.max(i(), Math.max(V(l), V(u)) * 17 + 20)), f = /* @__PURE__ */ M(() => V(d) - 20), p = /* @__PURE__ */ M(() => {
		let e = Math.max(V(l), V(u), 1);
		return Math.max(Math.min(14, (V(f) - e) / e), 2);
	}), m = /* @__PURE__ */ M(() => Eu(t.flows, {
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
			let n = V(m).nodes.filter((e) => e.column === t), r = Tu(n.map((e) => e.y + e.height / 2), 17, 17 / 2 - 10, V(f) + 10 - 17 / 2);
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
	function ne(e, t) {
		return n() ? e !== n() : r() ? t !== r() : !1;
	}
	function D(e) {
		e.column === 0 ? t.onSelectPattern?.(e.id) : t.onSelectOutcome?.(e.id);
	}
	function re(e) {
		return `${e} reflection${e === 1 ? "" : "s"}`;
	}
	function ie(e, t) {
		if (t <= 0) return "0%";
		let n = e / t * 100;
		return n > 0 && n < 1 ? "<1%" : `${Math.round(n)}%`;
	}
	let ae = /* @__PURE__ */ M(() => {
		if (V(y)?.kind !== "node") return [];
		let e = V(y).node;
		return V(m).links.filter((t) => e.column === 0 ? t.source === e.id : t.target === e.id).map((t) => ({
			id: e.column === 0 ? t.target : t.source,
			value: t.value
		})).sort((e, t) => t.value - e.value);
	});
	var oe = Iu(), se = z(I(oe), 2), ce = (e) => {
		W(e, Du());
	}, le = (e) => {
		var t = Fu(), n = L(t), r = I(n), i = I(r);
		Y(i, "transform", "translate(240, 10)");
		var s = I(i);
		q(s, 17, () => V(m).links, (e) => _(e), (e, t) => {
			var n = Ou();
			let r;
			B((e, i, a) => {
				r = J(n, 0, "sankey__link svelte-9kndtb", null, r, {
					dimmed: e,
					active: i,
					faded: a
				}), Y(n, "d", V(t).path);
			}, [
				() => ne(V(t).source, V(t).target),
				() => ee(V(t)),
				() => V(y) !== null && !ee(V(t))
			]), Cr("pointerenter", n, (e) => C(V(t), e)), H("pointermove", n, (e) => C(V(t), e)), W(e, n);
		}), q(z(s), 17, () => V(m).nodes, (e) => g(e), (e, t) => {
			let n = /* @__PURE__ */ M(() => V(v).get(g(V(t))) ?? V(t).y + V(t).height / 2);
			var r = ku();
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
				() => `${V(t).id}: ${re(V(t).value)}`,
				() => c(V(t).id)
			]), Cr("pointerenter", r, (e) => S(V(t), e)), H("pointermove", r, (e) => S(V(t), e)), H("click", r, () => D(V(t))), Cr("focus", o, () => w(V(t))), Cr("blur", o, T), H("keydown", o, (e) => {
				(e.key === "Enter" || e.key === " ") && (e.preventDefault(), D(V(t)));
			}), W(e, r);
		}), j(i), j(r);
		var l = z(r, 2), u = (e) => {
			var t = Pu(), n = I(t), r = (e) => {
				var t = Mu(), n = L(t), r = R(n, !0), i = z(n, 2), a = I(i), o = R(a, !0), s = R(z(a, 2));
				j(i);
				var c = z(i, 2), l = R(c, !0), u = z(c, 2);
				q(u, 21, () => V(ae).slice(0, 5), (e) => e.id, (e, t) => {
					var n = Au(), r = I(n), i = R(r, !0), a = R(z(r));
					j(n), B((e) => {
						G(i, V(t).id), G(a, `${V(t).value ?? ""} (${e ?? ""})`);
					}, [() => ie(V(t).value, V(y).node.value)]), W(e, n);
				}), j(u);
				var d = z(u, 2), f = (e) => {
					var t = ju(), n = R(t);
					B(() => G(n, `and ${V(ae).length - 5} more`)), W(e, t);
				};
				K(d, (e) => {
					V(ae).length > 5 && e(f);
				}), we(2), B((e, t) => {
					G(r, V(y).node.id), G(o, e), G(s, `${t ?? ""} of all`), G(l, V(y).node.column === 0 ? "Outcome" : "From patterns");
				}, [() => re(V(y).node.value), () => ie(V(y).node.value, V(h))]), W(e, t);
			}, i = (e) => {
				var t = Nu(), n = L(t), r = R(n, !0), i = z(n, 2), a = R(i), o = z(i, 2), s = I(o), c = R(s, !0), l = R(z(s, 2));
				j(o), B((e, t) => {
					G(r, V(y).link.source), G(a, `to ${V(y).link.target ?? ""}`), G(c, e), G(l, `${t ?? ""} of all`);
				}, [() => re(V(y).link.value), () => ie(V(y).link.value, V(h))]), W(e, t);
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
	K(se, (e) => {
		t.flows.length === 0 ? e(ce) : e(le, -1);
	}), j(oe), B(() => Y(oe, "aria-label", `Reflections by pattern and proposal outcome, ${V(h)} total`)), W(e, oe), Ge();
}
wr([
	"pointermove",
	"click",
	"keydown"
]);
//#endregion
//#region src/panes/Reflections.svelte
var zu = /* @__PURE__ */ U("<option> </option>"), Bu = /* @__PURE__ */ U("<div class=\"chips reflections-chips svelte-1qc7od9\"><span class=\"chip accent\"> </span> <button type=\"button\" class=\"chip\">Clear filter</button></div>"), Vu = /* @__PURE__ */ U("<li><!></li>"), Hu = /* @__PURE__ */ U("<ul class=\"list\"></ul>"), Uu = /* @__PURE__ */ U("<div class=\"empty\"><strong>No reflections yet</strong> They appear once the worker finishes reflecting on a session.</div>"), Wu = /* @__PURE__ */ U("<div class=\"empty\"><strong>No reflections match this filter</strong> Clear the search or the pattern filter to see all reflections.</div>"), Gu = /* @__PURE__ */ U("<p class=\"reflections-lesson svelte-1qc7od9\"> </p>"), Ku = /* @__PURE__ */ U("<span> </span>"), qu = /* @__PURE__ */ U("<li><button><div class=\"row__title\"><span class=\"grow\"> </span></div> <!> <div class=\"reflections-row__meta svelte-1qc7od9\"><span class=\"reflections-row__date muted svelte-1qc7od9\"> </span> <!></div></button></li>"), Ju = /* @__PURE__ */ U("<h4 class=\"day-heading svelte-1qc7od9\"> <span class=\"muted\"> </span></h4> <ul class=\"list\"></ul>", 1), Yu = /* @__PURE__ */ U("<div class=\"scroll-list\"></div>"), Xu = /* @__PURE__ */ U("<div class=\"panel__head\"><h3> </h3></div>"), Zu = /* @__PURE__ */ U("<!> <div><!></div>", 1), Qu = /* @__PURE__ */ U("<span class=\"mono\"> </span>"), $u = /* @__PURE__ */ U("<a class=\"chip accent svelte-1qc7od9\" href=\"#/review\"> </a>"), ed = /* @__PURE__ */ U("<div class=\"chips\"></div>"), td = /* @__PURE__ */ U("<p class=\"muted\">Nothing flagged as unverified.</p>"), nd = /* @__PURE__ */ U("<li class=\"svelte-1qc7od9\"> </li>"), rd = /* @__PURE__ */ U("<ul class=\"reflection-checklist svelte-1qc7od9\"></ul>"), id = /* @__PURE__ */ U("<p class=\"muted\">Empty.</p>"), ad = /* @__PURE__ */ U("<section><h4 class=\"reflection-section__heading svelte-1qc7od9\"> </h4> <!></section>"), od = /* @__PURE__ */ U("<div class=\"reflection-sections svelte-1qc7od9\"></div>"), sd = /* @__PURE__ */ U("<div class=\"meta\"><span class=\"mono\"> </span> <span> </span> <!> <!></div> <!> <!>", 1), cd = /* @__PURE__ */ U("<p class=\"muted\">Loading reflection&hellip;</p>"), ld = /* @__PURE__ */ U("<div class=\"empty\"><strong>No reflection selected</strong> Pick a reflection from the list to read what the loop learned.</div>"), ud = /* @__PURE__ */ U("<div class=\"panel reflections-sankey-panel svelte-1qc7od9\"><div class=\"panel__body svelte-1qc7od9\"><!></div></div> <div class=\"toolbar\"><input type=\"search\" placeholder=\"Search pattern or lesson\" aria-label=\"Search reflections\" class=\"reflections-search svelte-1qc7od9\"/> <select aria-label=\"Filter by pattern\" class=\"reflections-pattern-select svelte-1qc7od9\"><option> </option><!></select> <button>Refresh</button></div> <!> <div class=\"reflections-split svelte-1qc7od9\"><div class=\"panel svelte-1qc7od9\"><div class=\"panel__head\"><h3>Reflections</h3> <span class=\"badge\"> </span></div> <div class=\"panel__body\"><!></div></div> <div class=\"panel svelte-1qc7od9\"><!> <div class=\"panel__body\"><!></div></div></div>", 1), dd = {
	hash: "svelte-1qc7od9",
	code: "\n  /* reflections */.reflections-sankey-panel.svelte-1qc7od9 .panel__body:where(.svelte-1qc7od9) {padding:1rem 1rem 0.5rem;}.reflections-search.svelte-1qc7od9 {min-width:14rem;}.reflections-pattern-select.svelte-1qc7od9 {min-width:12rem;}.reflections-chips.svelte-1qc7od9 {margin:0 0 0.9rem;}.reflections-split.svelte-1qc7od9 {display:grid;grid-template-columns:minmax(16rem, 24rem) minmax(0, 1fr);gap:1rem;align-items:start;}.reflections-split.svelte-1qc7od9 > :where(.svelte-1qc7od9) {min-width:0;}.day-heading.svelte-1qc7od9 {margin:0.9rem 0 0.3rem;padding:0 0.75rem;font-size:var(--fs-xs);font-weight:600;color:var(--muted);text-transform:uppercase;letter-spacing:0.03em;}.day-heading.svelte-1qc7od9:first-child {margin-top:0;}.reflections-row.svelte-1qc7od9 {padding-top:0.4rem;padding-bottom:0.4rem;}.reflections-row__meta.svelte-1qc7od9 {display:flex;flex-wrap:wrap;align-items:center;gap:0.3rem 0.4rem;margin-top:0.35rem;}.reflections-row__date.svelte-1qc7od9 {margin-right:0.2rem;font-size:var(--fs-xs);font-weight:400;font-variant-numeric:tabular-nums;}.reflections-row__meta.svelte-1qc7od9 .chip:where(.svelte-1qc7od9) {height:1.2rem;padding:0 0.45rem;}\n\n  /* Two lines of the lesson, not one cut mid-word. */.reflections-lesson.svelte-1qc7od9 {display:-webkit-box;margin:0.15rem 0 0;color:var(--muted);font-size:var(--fs-sm);line-height:1.35;overflow:hidden;-webkit-box-orient:vertical;-webkit-line-clamp:2;line-clamp:2;}a.chip.svelte-1qc7od9 {text-decoration:none;}.reflection-sections.svelte-1qc7od9 {display:flex;flex-direction:column;gap:0.75rem;margin-top:0.75rem;}.reflection-section.svelte-1qc7od9 {padding:0.6rem 0.75rem;border:1px solid var(--border);border-radius:var(--r-md);background:var(--panel);}.reflection-section__heading.svelte-1qc7od9 {margin:0 0 0.35rem;font-size:var(--fs-xs);font-weight:600;color:var(--fg-soft);text-transform:uppercase;letter-spacing:0.03em;}.reflection-section.svelte-1qc7od9 .body-doc {font-size:var(--fs-sm);}.reflection-section--lesson.svelte-1qc7od9 {background:var(--accent-soft);border-color:transparent;border-left:3px solid var(--accent);}.reflection-section--lesson.svelte-1qc7od9 .reflection-section__heading:where(.svelte-1qc7od9) {color:var(--accent);}.reflection-section--unverified.svelte-1qc7od9 {background:transparent;border-style:dashed;}.reflection-checklist.svelte-1qc7od9 {margin:0;padding-left:1.1rem;color:var(--muted);font-size:var(--fs-sm);}.reflection-checklist.svelte-1qc7od9 li:where(.svelte-1qc7od9) {margin:0.15rem 0;}\n\n  @media (max-width: 45rem) {.reflections-split.svelte-1qc7od9 {grid-template-columns:minmax(0, 1fr);}\n  }"
};
function fd(e, t) {
	We(t, !0), si(e, dd);
	let n = /* @__PURE__ */ P(Xt([])), r = /* @__PURE__ */ P(!0), i = /* @__PURE__ */ P(Xt([])), a = /* @__PURE__ */ P(Xt([])), o = /* @__PURE__ */ P(""), s = /* @__PURE__ */ P(null), c = /* @__PURE__ */ P(!1), l = /* @__PURE__ */ P(null), u = /* @__PURE__ */ P(null), d = /* @__PURE__ */ P(null), f = /* @__PURE__ */ P(!1), p = /* @__PURE__ */ P(Xt(/* @__PURE__ */ new Set())), m = /* @__PURE__ */ P(Xt([])), h = /* @__PURE__ */ M(() => eu(V(n))), g = /* @__PURE__ */ M(() => tu(V(n), 10)), _ = /* @__PURE__ */ M(() => au(V(n), V(i), V(a), 10, V(m))), v = /* @__PURE__ */ M(() => V(s) ? `Pattern: ${V(s)}` : V(c) ? nu : V(l) ? `Outcome: ${V(l)}` : null), y = /* @__PURE__ */ M(() => {
		let e = V(o).trim().toLowerCase();
		return V(n).filter((t) => V(s) && t.pattern !== V(s) || V(c) && V(g).has(t.pattern) || V(l) && iu(t.pattern, V(i), V(a)) !== V(l) ? !1 : !e || t.pattern.toLowerCase().includes(e) || (t.lesson ?? "").toLowerCase().includes(e));
	}), b = /* @__PURE__ */ M(() => Ql(V(y))), x = /* @__PURE__ */ M(() => V(d) ? ou(V(d).body) : []);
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
	async function ne() {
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
	async function D() {
		try {
			let e = await Z("review.queue", { world: Q.world });
			F(m, e, !0), F(p, new Set(e.map((e) => e.pattern)), !0);
		} catch {
			F(p, /* @__PURE__ */ new Set(), !0), F(m, [], !0);
		}
	}
	async function re() {
		try {
			let [e, t] = await Promise.all([Z("router.inventory", { world: Q.world }), Z("curriculum.plan", { world: Q.world })]);
			F(i, e, !0), F(a, t.actions, !0);
		} catch (e) {
			$(`could not load proposal outcomes: ${e.message}`), F(i, [], !0), F(a, [], !0);
		}
	}
	async function ie(e) {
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
	function ae() {
		let e = window.location.hash.replace(/^#\/?/, "").split("/");
		return e[0] === "reflections" && e[1] ? decodeURIComponent(e[1]) : null;
	}
	function oe() {
		let e = ae();
		e && e !== V(u) && ie(e);
	}
	Ui(() => (ne().then(() => {
		let e = ae();
		e && ie(e);
	}), D(), re(), window.addEventListener("hashchange", oe), () => window.removeEventListener("hashchange", oe)));
	var se = ud(), ce = L(se), le = I(ce), ue = I(le), de = (e) => {
		Mc(e, { height: "280px" });
	}, fe = (e) => {
		Ru(e, {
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
	K(ue, (e) => {
		V(r) ? e(de) : e(fe, -1);
	}), j(le), j(ce);
	var pe = z(ce, 2), me = I(pe);
	Ai(me);
	var he = z(me, 2), ge = I(he), _e = R(ge);
	ge.value = ge.__value = "", q(z(ge), 17, () => V(h), (e) => e.pattern, (e, t) => {
		var n = zu(), r = R(n), i = {};
		B(() => {
			G(r, `${V(t).pattern ?? ""} (${V(t).count ?? ""})`), i !== (i = V(t).pattern) && (n.value = (n.__value = i) ?? "");
		}), W(e, n);
	}), j(he);
	var ve;
	Si(he);
	var ye = z(he, 2);
	j(pe);
	var O = z(pe, 2), be = (e) => {
		var t = Bu(), n = I(t), r = R(n, !0), i = z(n, 2);
		j(t), B(() => G(r, V(v))), H("click", i, ee), W(e, t);
	};
	K(O, (e) => {
		V(v) && e(be);
	});
	var k = z(O, 2), xe = I(k), A = I(xe), Se = R(z(I(A), 2), !0);
	j(A);
	var Ce = z(A, 2), we = I(Ce), Te = (e) => {
		var t = Hu();
		q(t, 20, () => Array.from({ length: 6 }), Yr, (e, t) => {
			var n = Vu();
			Mc(I(n), { height: "2.6rem" }), j(n), W(e, n);
		}), j(t), W(e, t);
	}, Ee = (e) => {
		W(e, Uu());
	}, De = (e) => {
		W(e, Wu());
	}, Oe = (e) => {
		var t = Yu();
		q(t, 21, () => V(b), (e) => e.day, (e, t) => {
			var n = Ju(), r = L(n), i = I(r), a = R(z(i));
			j(r);
			var o = z(r, 2);
			q(o, 21, () => V(t).items, (e) => e.id, (e, t) => {
				var n = qu(), r = I(n);
				let i;
				var a = I(r), o = I(a), s = R(o, !0);
				j(a);
				var c = z(a, 2), l = (e) => {
					var n = Gu(), r = R(n, !0);
					B((e) => G(r, e), [() => S(V(t).lesson)]), W(e, n);
				}, d = /* @__PURE__ */ M(() => S(V(t).lesson));
				K(c, (e) => {
					V(d) && e(l);
				});
				var f = z(c, 2), p = I(f), m = R(p, !0);
				q(z(p, 2), 17, () => C(V(t)), Yr, (e, t) => {
					var n = Ku(), r = R(n, !0);
					B(() => {
						J(n, 1, `chip ${V(t).cls ?? ""}`, "svelte-1qc7od9"), G(r, V(t).label);
					}), W(e, n);
				}), j(f), j(r), j(n), B((e) => {
					i = J(r, 1, "row reflections-row svelte-1qc7od9", null, i, { selected: V(t).id === V(u) }), Y(o, "title", V(t).pattern), G(s, V(t).pattern), G(m, e);
				}, [() => $s($l(V(t)))]), H("click", r, () => ie(V(t).id)), W(e, n);
			}), j(o), B((e) => {
				G(i, `${V(t).label ?? ""} `), G(a, `(${e ?? ""})`);
			}, [() => tc(V(t).items.length, "reflection")]), W(e, n);
		}), j(t), W(e, t);
	};
	K(we, (e) => {
		V(r) ? e(Te) : V(n).length === 0 ? e(Ee, 1) : V(y).length === 0 ? e(De, 2) : e(Oe, -1);
	}), j(Ce), j(xe);
	var ke = z(xe, 2), Ae = I(ke), je = (e) => {
		var t = Xu(), n = R(I(t), !0);
		j(t), B(() => G(n, V(d).pattern)), W(e, t);
	};
	K(Ae, (e) => {
		V(d) && e(je);
	});
	var Me = z(Ae, 2), Ne = I(Me), Pe = (e) => {
		var t = Zu(), n = L(t);
		Mc(n, {
			height: "1.2rem",
			width: "12rem"
		});
		var r = z(n, 2);
		vi(r, "", {}, { "margin-top": "0.6rem" }), Mc(I(r), { height: "10rem" }), j(r), W(e, t);
	}, Fe = (e) => {
		var t = sd(), n = L(t), r = I(n), i = R(r, !0), a = z(r, 2), o = R(a, !0), s = z(a, 2), c = (e) => {
			var t = Qu(), n = R(t, !0);
			B(() => G(n, V(d).session_id)), W(e, t);
		};
		K(s, (e) => {
			V(d).session_id && e(c);
		});
		var l = z(s, 2), u = (e) => {
			var t = $u(), n = R(t);
			B(() => G(n, `${V(d).pattern ?? ""}, in review`)), W(e, t);
		}, f = /* @__PURE__ */ M(() => V(p).has(V(d).pattern));
		K(l, (e) => {
			V(f) && e(u);
		}), j(n);
		var m = z(n, 2), h = (e) => {
			var t = ed();
			q(t, 21, () => C(V(d)), Yr, (e, t) => {
				var n = Ku(), r = R(n, !0);
				B(() => {
					J(n, 1, `chip ${V(t).cls ?? ""}`, "svelte-1qc7od9"), G(r, V(t).label);
				}), W(e, n);
			}), j(t), W(e, t);
		}, g = /* @__PURE__ */ M(() => C(V(d)).length > 0);
		K(m, (e) => {
			V(g) && e(h);
		});
		var _ = z(m, 2), v = (e) => {
			var t = od();
			q(t, 21, () => V(x), (e) => e.heading, (e, t) => {
				var n = ad();
				let r;
				var i = I(n), a = R(i, !0), o = z(i, 2), s = (e) => {
					var n = Fr(), r = L(n), i = (e) => {
						W(e, td());
					}, a = /* @__PURE__ */ M(() => te(V(t).text).length === 0), o = (e) => {
						var n = rd();
						q(n, 21, () => te(V(t).text), Yr, (e, t) => {
							var n = nd(), r = R(n, !0);
							B(() => G(r, V(t))), W(e, n);
						}), j(n), W(e, n);
					};
					K(r, (e) => {
						V(a) ? e(i) : e(o, -1);
					}), W(e, n);
				}, c = (e) => {
					bu(e, { get text() {
						return V(t).text;
					} });
				}, l = (e) => {
					W(e, id());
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
			bu(e, { get text() {
				return V(d).body;
			} });
		};
		K(_, (e) => {
			V(x).length > 0 ? e(v) : e(y, -1);
		}), B((e) => {
			G(i, V(d).id), G(o, e);
		}, [() => $s($l(V(d)))]), W(e, t);
	}, Ie = (e) => {
		W(e, cd());
	}, Le = (e) => {
		W(e, ld());
	};
	K(Ne, (e) => {
		V(f) ? e(Pe) : V(d) ? e(Fe, 1) : V(u) ? e(Ie, 2) : e(Le, -1);
	}), j(Me), j(ke), j(k), B(() => {
		G(_e, `All patterns (${V(n).length ?? ""})`), ve !== (ve = V(s) ?? "") && (he.value = (he.__value = ve) ?? "", xi(he, ve)), G(Se, V(y).length);
	}), Fi(me, () => V(o), (e) => F(o, e)), H("change", he, (e) => w(e.target.value)), H("click", ye, ne), W(e, se), Ge();
}
wr(["change", "click"]);
//#endregion
//#region ../../node_modules/.bun/svelte@5.57.0/node_modules/svelte/src/reactivity/map.js
var pd = class extends Map {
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
}, md = /^(\d{4}-\d{2}-\d{2})-/;
function hd(e) {
	let t = /* @__PURE__ */ new Map();
	for (let n of e) {
		let e = md.exec(n), r = e ? e[1] : "unknown";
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
function gd(e) {
	let t = (e ?? "").split("\n")[0].trim();
	return t.length > 60 ? `${t.slice(0, 57)}...` : t;
}
function _d(e, t, n = []) {
	let r = new Set(t), i = new Map(n.map((e) => [e.pattern, e.live_state]));
	return e.filter((e) => e.action === "escalate").map((e) => ({
		pattern: e.pattern,
		reason: e.reason,
		evidenceCount: e.source_count,
		hasProposal: r.has(e.pattern),
		...i.get(e.pattern) ? { liveState: i.get(e.pattern) } : {}
	})).sort((e, t) => e.pattern < t.pattern ? -1 : +(e.pattern > t.pattern));
}
function vd(e, t) {
	return e.get(t) ?? "";
}
function yd(e, t) {
	return e === null || t === null ? null : e === t.pattern ? e : null;
}
function bd(e) {
	return e?.remote_error ? {
		verb: `rejected locally; publish failed: ${e.remote_error}`,
		kind: "error"
	} : {
		verb: "rejected",
		kind: "ok"
	};
}
function xd(e) {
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
var Sd = /* @__PURE__ */ U("<span> </span>"), Cd = /* @__PURE__ */ U("<div class=\"diff-view\"><div class=\"diff-view__bar svelte-dnz73y\"><label class=\"control svelte-dnz73y\"><input type=\"checkbox\"/> <span>Wrap lines</span></label></div> <pre></pre></div>"), wd = {
	hash: "svelte-dnz73y",
	code: ".diff-view__bar.svelte-dnz73y {display:flex;justify-content:flex-end;margin-bottom:0.35rem;}.diff-view__bar.svelte-dnz73y .control:where(.svelte-dnz73y) {display:inline-flex;align-items:center;gap:0.35rem;font-size:var(--fs-xs);color:var(--muted);}.diff.nowrap.svelte-dnz73y {white-space:pre;overflow-x:auto;}\n\n  /* Same colours as the shared pre.diff rule, plus a dimmed hunk header: a\n     line of @@ markers reads as structure, not content, and full accent\n     colour competed with the add/remove lines for attention. */.add.svelte-dnz73y {color:var(--ok);}.del.svelte-dnz73y {color:var(--err);}.hunk.svelte-dnz73y {color:var(--muted);opacity:0.85;}"
};
function Td(e, t) {
	We(t, !0), si(e, wd);
	let n = X(t, "text", 3, ""), r = /* @__PURE__ */ M(() => lu(n())), i = /* @__PURE__ */ P(!0);
	var a = Cd(), o = I(a), s = I(o), c = I(s);
	Ai(c), we(2), j(s), j(o);
	var l = z(o, 2);
	let u;
	q(l, 21, () => V(r), Yr, (e, t) => {
		var n = Sd(), r = R(n, !0);
		B(() => {
			J(n, 1, di(V(t).cls), "svelte-dnz73y"), G(r, V(t).text + "\n");
		}), W(e, n);
	}), j(l), j(a), B(() => u = J(l, 1, "diff svelte-dnz73y", null, u, { nowrap: !V(i) })), Ii(c, () => V(i), (e) => F(i, e)), W(e, a), Ge();
}
//#endregion
//#region src/panes/Review.svelte
var Ed = /* @__PURE__ */ U("<div class=\"empty\"><strong>Nothing is staged</strong> Run curriculum from the Loop pane to look for patterns that reached the threshold.</div>"), Dd = /* @__PURE__ */ U("<span class=\"chip warn\">retirement</span>"), Od = /* @__PURE__ */ U("<li><button role=\"option\"><div class=\"row__title\"><span aria-hidden=\"true\"></span> <span class=\"grow\"> </span></div> <div class=\"meta\"><span class=\"chip\"> </span> <!> <span class=\"chip\"> </span> <span> </span></div></button></li>"), kd = /* @__PURE__ */ U("<ul class=\"list scroll-list\" role=\"listbox\" aria-label=\"Staged proposals\"></ul>"), Ad = /* @__PURE__ */ U("<div class=\"panel\"><div class=\"panel__body\"><div class=\"skeleton-stack svelte-57b3fn\"><!> <!> <!> <!></div></div></div>"), jd = /* @__PURE__ */ U("<div class=\"panel\"><div class=\"panel__body\"><div class=\"notice error\"> </div></div></div>"), Md = /* @__PURE__ */ U("<span class=\"badge mono\"> </span>"), Nd = /* @__PURE__ */ U("<div class=\"notice\"> </div>"), Pd = /* @__PURE__ */ U("<p>This proposal replaces <strong class=\"mono\"> </strong> </p>"), Fd = /* @__PURE__ */ U("<p>This proposal revises <strong class=\"mono\"> </strong>.</p>"), Id = /* @__PURE__ */ U("<li><span class=\"mono\"> </span> <span class=\"chip\"> </span> <span> </span></li>"), Ld = /* @__PURE__ */ U("<div class=\"panel proposal-evaluation\"><div class=\"panel__head\"><h3> </h3></div> <div class=\"panel__body\"><!> <p> </p> <details><summary>Per-example results</summary> <ul class=\"list\"></ul></details></div></div>"), Rd = /* @__PURE__ */ U("<div class=\"notice error\"> </div>"), zd = /* @__PURE__ */ U("<div class=\"notice error\">This proposal changed after it was opened. Press Refresh, then open it again before acting.</div>"), Bd = /* @__PURE__ */ U("<div class=\"sources__day svelte-57b3fn\"><span class=\"chip\"> </span> <span class=\"muted\"> </span></div>"), Vd = /* @__PURE__ */ U("<div class=\"sources__panel svelte-57b3fn\"></div>"), Hd = /* @__PURE__ */ U("<div class=\"sources svelte-57b3fn\"><button class=\"ghost sources__toggle svelte-57b3fn\"> </button> <!></div>"), Ud = /* @__PURE__ */ U("<div class=\"notice revise-note svelte-57b3fn\"><span class=\"grow\"> </span> <button class=\"ghost\" aria-label=\"Dismiss requested-changes note\">Dismiss</button></div>"), Wd = /* @__PURE__ */ U("<pre class=\"file svelte-57b3fn\"> </pre>"), Gd = /* @__PURE__ */ U("<span class=\"muted\"> </span>"), Kd = /* @__PURE__ */ U("<button>Cancel</button> <button class=\"primary\">Submit</button>", 1), qd = /* @__PURE__ */ U("<div class=\"revise-panel svelte-57b3fn\"><label for=\"revise-instruction\" class=\"svelte-57b3fn\">Request changes</label> <textarea id=\"revise-instruction\" placeholder=\"Describe what should change. The drafter will rewrite the proposal and keep the rest.\" class=\"svelte-57b3fn\"></textarea> <div class=\"revise-panel__foot svelte-57b3fn\"><span class=\"muted\"> </span> <span class=\"spacer\"></span> <!></div></div>"), Jd = /* @__PURE__ */ U("<button class=\"primary svelte-57b3fn\"> </button>"), Yd = /* @__PURE__ */ U("<button class=\"danger svelte-57b3fn\">Reject proposal</button>"), Xd = /* @__PURE__ */ U("<option> </option>"), Zd = /* @__PURE__ */ U("<div class=\"panel\"><div class=\"panel__head\"><h3> </h3> <span class=\"chip\"> </span> <!> <span class=\"spacer\"></span> <span> </span></div> <div class=\"panel__body detail-scroll svelte-57b3fn\"><!> <!> <!> <!> <!> <!> <div class=\"tabs svelte-57b3fn\" role=\"tablist\"><button type=\"button\" role=\"tab\">Proposal</button> <button type=\"button\" role=\"tab\">Diff</button></div> <!></div></div> <div class=\"detail-footer svelte-57b3fn\"><!> <div class=\"action-bar svelte-57b3fn\"><!> <button class=\"svelte-57b3fn\">Request changes</button> <!> <button class=\"danger svelte-57b3fn\">Discard</button> <span class=\"toolbar__spacer svelte-57b3fn\"></span> <label class=\"control svelte-57b3fn\"><span>Move to</span> <select class=\"svelte-57b3fn\"></select></label> <button class=\"svelte-57b3fn\">Apply</button></div></div>", 1), Qd = /* @__PURE__ */ U("<div class=\"panel\"><div class=\"panel__body\"><div class=\"empty\"><strong>No proposal selected</strong> Pick a staged proposal from the list to review its diff and decide.</div></div></div>"), $d = /* @__PURE__ */ U("<div class=\"empty\"><strong>Nothing escalated.</strong> An artifact lands here when it keeps recurring at nearly its pre-redraft rate after using up its redraft budget.</div>"), ef = /* @__PURE__ */ U("<span class=\"chip accent\">proposal staged</span>"), tf = /* @__PURE__ */ U("<li class=\"escalated__row svelte-57b3fn\"><div class=\"row__title\"><span class=\"grow mono\"> </span> <span class=\"chip\"> </span> <!></div> <p class=\"meta\"> </p> <div class=\"escalated__action svelte-57b3fn\"><input type=\"text\" placeholder=\"Optional instruction for the redraft\" class=\"svelte-57b3fn\"/> <button><!></button></div></li>"), nf = /* @__PURE__ */ U("<p class=\"meta escalated__hint svelte-57b3fn\">Create proposal always keeps the current artifact type and sends this row's reason to the drafter. For a type change, use Move to on the\n        proposal once it opens here, or Rehome from Artifacts.</p> <ul class=\"list\"></ul>", 1), rf = /* @__PURE__ */ U("<div class=\"toolbar\"><button>Refresh</button></div> <div class=\"split\"><div class=\"panel\"><div class=\"panel__head\"><h3>Staged proposals</h3> <span class=\"badge accent\"> </span></div> <div class=\"panel__body\"><!></div></div> <div class=\"detail svelte-57b3fn\"><!></div></div> <div class=\"panel escalated svelte-57b3fn\"><div class=\"panel__head\"><h3>Escalated</h3> <span class=\"badge warn\"> </span> <span class=\"spacer\"></span> <span class=\"meta\">Recurring almost as often as before a redraft. Try one more redraft, or change the type or split the pattern yourself.</span></div> <div class=\"panel__body\"><!></div></div>", 1), af = {
	hash: "svelte-57b3fn",
	code: "\n  /* review */.file.svelte-57b3fn {max-height:26rem;margin:0;overflow:auto;padding:0.75rem 0.85rem;border:1px solid var(--border);border-radius:var(--r-md);background:var(--panel);font-family:var(--font-mono);font-size:var(--fs-sm);line-height:1.55;white-space:pre-wrap;overflow-wrap:anywhere;}.detail.svelte-57b3fn {display:flex;flex-direction:column;gap:1.1rem;}.skeleton-stack.svelte-57b3fn {display:flex;flex-direction:column;gap:0.6rem;}.revise-note.svelte-57b3fn {align-items:center;background:var(--panel);}.detail-scroll.svelte-57b3fn {scroll-margin-bottom:1rem;}.sources.svelte-57b3fn {margin:0 0 0.9rem;}.sources__toggle.svelte-57b3fn {font-size:var(--fs-xs);padding:0.2rem 0.5rem;}.sources__panel.svelte-57b3fn {display:flex;flex-wrap:wrap;gap:0.4rem 0.6rem;margin-top:0.5rem;padding:0.6rem 0.7rem;border:1px solid var(--border);border-radius:var(--r-md);background:var(--panel);}.sources__day.svelte-57b3fn {display:flex;align-items:center;gap:0.35rem;font-size:var(--fs-xs);}.tabs.svelte-57b3fn {display:flex;gap:0.3rem;margin:0 0 0.75rem;border-bottom:1px solid var(--border);}.tabs.svelte-57b3fn button:where(.svelte-57b3fn) {background:none;border:none;border-radius:0;border-bottom:2px solid transparent;padding:0.4rem 0.2rem;margin-right:0.9rem;color:var(--muted);font-weight:500;}.tabs.svelte-57b3fn button.active:where(.svelte-57b3fn) {color:var(--fg);border-bottom-color:var(--accent);}\n\n  /* The footer (revise panel plus action bar) sticks as one unit; the panel\n     body above gets padding-bottom bound to this element's rendered height,\n     so the sticky footer never covers the last lines of the proposal. */.detail-footer.svelte-57b3fn {position:sticky;bottom:0;display:flex;flex-direction:column;background:var(--surface);border-top:1px solid var(--border);\n    /* Lets .action-bar query its own rendered width below, since the detail\n       column's width depends on the rail and list panel next to it, not the\n       viewport. */container-type:inline-size;}.action-bar.svelte-57b3fn {display:grid;grid-template-columns:auto auto auto 1fr auto auto;align-items:center;gap:0.6rem;padding:0.75rem 0.9rem;}\n\n  /* Below this width the six-item row no longer fits. Wrapping each item on\n     its own stranded Apply alone on its own line. Put Move to and Apply on\n     one grid row instead, so they always wrap or stay together as a pair. */\n  @container (max-width: 34rem) {.action-bar.svelte-57b3fn {grid-template-columns:1fr 1fr;row-gap:0.5rem;}.action-bar.svelte-57b3fn > :where(.svelte-57b3fn):nth-child(1) {grid-column:1 / -1;}.action-bar.svelte-57b3fn > :where(.svelte-57b3fn):nth-child(2) {grid-column:1;}.action-bar.svelte-57b3fn > :where(.svelte-57b3fn):nth-child(3) {grid-column:2;}.action-bar.svelte-57b3fn > :where(.svelte-57b3fn):nth-child(4) {display:none;}.action-bar.svelte-57b3fn > :where(.svelte-57b3fn):nth-child(5) {grid-column:1;}.action-bar.svelte-57b3fn > :where(.svelte-57b3fn):nth-child(6) {grid-column:2;}.action-bar.svelte-57b3fn .control:where(.svelte-57b3fn) {min-width:0;}.action-bar.svelte-57b3fn select:where(.svelte-57b3fn) {min-width:0;width:100%;}\n  }.revise-panel.svelte-57b3fn {display:flex;flex-direction:column;gap:0.4rem;padding:0.75rem 0.9rem;border-bottom:1px solid var(--border);}.revise-panel.svelte-57b3fn label:where(.svelte-57b3fn) {font-size:var(--fs-sm);font-weight:600;}.revise-panel.svelte-57b3fn textarea:where(.svelte-57b3fn) {min-height:5.5rem;resize:vertical;}.revise-panel__foot.svelte-57b3fn {display:flex;align-items:center;gap:0.5rem;font-size:var(--fs-xs);}.escalated.svelte-57b3fn {margin-top:1.1rem;}.escalated__hint.svelte-57b3fn {margin:0 0 0.75rem;}.escalated__row.svelte-57b3fn {display:flex;flex-direction:column;gap:0.4rem;}.escalated__action.svelte-57b3fn {display:flex;gap:0.5rem;}.escalated__action.svelte-57b3fn input:where(.svelte-57b3fn) {flex:1;min-width:0;}"
};
function of(e, t) {
	We(t, !0), si(e, af);
	let n = [
		"skill",
		"hook",
		"rule",
		"agent",
		"none"
	], r = 4e3, i = /* @__PURE__ */ P(Xt([])), a = /* @__PURE__ */ P(Xt([])), o = /* @__PURE__ */ P(Xt([])), s = /* @__PURE__ */ M(() => _d(V(o), V(i).map((e) => e.pattern), V(a))), c = new pd(), l = /* @__PURE__ */ P(Xt(/* @__PURE__ */ new Set())), u = /* @__PURE__ */ P(null), d = /* @__PURE__ */ P(""), f = /* @__PURE__ */ P(null), p = /* @__PURE__ */ P(null), m = /* @__PURE__ */ P(!1), h = /* @__PURE__ */ P("skill"), g = /* @__PURE__ */ P(!1), _ = /* @__PURE__ */ P(null), v = /* @__PURE__ */ P(null), y = 0, b = /* @__PURE__ */ P("proposal"), x = /* @__PURE__ */ P(!1), S = /* @__PURE__ */ P(!1), C = /* @__PURE__ */ P(""), w = /* @__PURE__ */ P(!1), T = /* @__PURE__ */ P(null), E = /* @__PURE__ */ P(0), ee = null, te = /* @__PURE__ */ P(64);
	function ne() {
		F(T, Date.now(), !0), F(E, 0), ee = setInterval(() => {
			F(E, Math.floor((Date.now() - (V(T) ?? Date.now())) / 1e3), !0);
		}, 1e3);
	}
	function D() {
		ee && clearInterval(ee), ee = null, F(T, null);
	}
	Wi(D);
	async function re() {
		F(p, null);
		try {
			F(i, await Z("review.queue", { world: Q.world }), !0);
		} catch (e) {
			$(`could not load review queue: ${e.message}`);
		}
	}
	async function ie() {
		let e = Q.world;
		try {
			let [t, n] = await Promise.all([Z("curriculum.plan", { world: e }), Z("router.inventory", { world: e })]);
			if (Q.world !== e) return;
			F(o, t.actions, !0), F(a, n, !0);
		} catch (e) {
			$(`could not load escalations: ${e.message}`);
		}
	}
	async function ae() {
		await Promise.all([re(), ie()]);
	}
	async function oe(e) {
		if (V(w)) return;
		F(f, e, !0), F(u, null), F(d, ""), F(p, null), F(_, null), F(g, !0), F(b, "proposal"), F(x, !1), F(S, !1), F(v, null);
		let t = ++y, n, r;
		try {
			[n, r] = await Promise.all([Z("review.detail", {
				world: Q.world,
				pattern: e
			}), Z("review.diff", {
				world: Q.world,
				pattern: e
			})]);
		} catch (n) {
			t === y && (F(_, {
				pattern: e,
				message: n.message
			}, !0), F(g, !1), $(`could not load proposal: ${n.message}`));
			return;
		}
		if (t !== y) return;
		let i = n.reviewed_state === r.reviewed_state;
		F(m, !i), F(p, i ? n.reviewed_state : null, !0), F(u, n, !0), F(d, r.diff, !0), F(h, n.artifact_type, !0), F(g, !1);
	}
	function se(e) {
		e < 0 || e >= V(i).length || oe(V(i)[e].pattern);
	}
	function ce(e) {
		if (V(w) || V(i).length === 0 || e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
		e.preventDefault();
		let t = V(i).findIndex((e) => e.pattern === V(f));
		e.key === "ArrowDown" ? se(t === -1 ? 0 : Math.min(t + 1, V(i).length - 1)) : se(t === -1 ? 0 : Math.max(t - 1, 0));
	}
	async function le(e, t) {
		let n = V(p);
		F(p, null);
		try {
			let r = await e(n);
			if (r && typeof r == "object" && "verb" in r) {
				let e = r;
				$(`${V(f)} ${e.verb}`, e.kind);
			} else $(`${V(f)} ${typeof r == "string" ? r : t}`, "ok");
		} catch (e) {
			$(`could not act on ${V(f)}: ${e.message}`);
		}
		F(f, null), F(u, null), F(S, !1), F(v, null), await ae(), Q.statusSeq += 1;
	}
	function ue() {
		let e = yd(V(f), V(u));
		e && le(async (t) => xd(await Z("skill.accept", {
			world: Q.world,
			pattern: e,
			reviewed_state: t
		})), "accepted");
	}
	function de() {
		let e = yd(V(f), V(u));
		e && le(async (t) => bd(await Z("skill.reject", {
			world: Q.world,
			pattern: e,
			...t ? { reviewed_state: t } : {}
		})), "rejected");
	}
	function fe() {
		let e = yd(V(f), V(u));
		e && window.confirm(`Discard ${e}? The branch is deleted and the pattern is hidden until new evidence brings it back.`) && le(() => Z("router.delete", {
			world: Q.world,
			pattern: e,
			confirm: !0
		}), "discarded");
	}
	function pe() {
		let e = yd(V(f), V(u));
		if (!e) return;
		let t = V(h) === "none" ? "retirement staged. Accept it to remove the artifact." : `re-home to ${V(h)} staged. Accept it to apply the move.`, n = V(h) === "none";
		le(() => Z("router.rehome", {
			world: Q.world,
			pattern: e,
			artifact_type: V(h),
			confirm: n
		}), t);
	}
	function me() {
		F(S, !0);
	}
	function he() {
		F(v, null);
	}
	function ge() {
		F(S, !1), F(C, "");
	}
	async function _e() {
		let e = V(f), t = V(C).trim();
		if (e && V(u) && V(p) !== null && t.length !== 0) {
			F(w, !0), ne();
			try {
				let n = await Z("review.revise", {
					world: Q.world,
					pattern: e,
					reviewed_state: V(p),
					instruction: t
				});
				V(f) === e && (F(u, n.detail, !0), F(d, n.diff, !0), F(p, n.reviewed_state, !0), F(m, !1), F(b, "diff"), F(S, !1), F(C, ""), F(v, t, !0)), $(`Revised: ${gd(t)}`, "ok");
			} catch (t) {
				$(`could not revise ${e}: ${t.message}`);
			} finally {
				F(w, !1), D();
			}
		}
	}
	function ve(e, t) {
		c.set(e, t);
	}
	async function ye(e) {
		if (V(l).has(e) || V(w)) return;
		let t = V(s).find((t) => t.pattern === e);
		if (!t) return;
		if (t.hasProposal) {
			await oe(e);
			return;
		}
		if (!t.liveState) {
			$(`${e}: the live revision is unavailable; refresh before submitting.`);
			return;
		}
		F(l, new Set(V(l)).add(e), !0);
		let n = vd(c, e).trim(), r = Q.world, i = y;
		try {
			let a = await Z("requests.refine", {
				world: r,
				request_id: $o(),
				pattern: e,
				live_state: t.liveState,
				...t.reason ? { reason: t.reason } : {},
				...n.length > 0 ? { instruction: n } : {}
			});
			if (i !== y || Q.world !== r) {
				$(`${e}: request ${a.request.state} in ${r}.`, "ok");
				return;
			}
			if (ve(e, ""), $(`${e}: request ${a.request.state}.`, "ok"), await ae(), i !== y || Q.world !== r) return;
			Q.statusSeq += 1;
		} catch (t) {
			let n = i !== y || Q.world !== r, a = t.message;
			$(n ? `could not queue a proposal for ${e} in ${r}: ${a}` : `could not queue a proposal for ${e}: ${a}`);
		} finally {
			let t = new Set(V(l));
			t.delete(e), F(l, t, !0);
		}
	}
	let O = /* @__PURE__ */ M(() => yd(V(f), V(u))), be = /* @__PURE__ */ M(() => V(O) !== null && V(p) !== null && !V(u)?.accept_blocked), k = /* @__PURE__ */ M(() => V(be) && !V(w)), xe = /* @__PURE__ */ M(() => V(u) ? V(u).accept_blocked ? {
		cls: "err",
		label: "Accept blocked"
	} : V(m) ? {
		cls: "warn",
		label: "Out of sync"
	} : V(be) ? {
		cls: "ok",
		label: "Ready to accept"
	} : {
		cls: "warn",
		label: "Loading"
	} : {
		cls: "",
		label: ""
	}), A = /* @__PURE__ */ M(() => V(k) ? "" : V(w) ? "Wait for the revision to finish." : V(u)?.accept_blocked ? `Accept is blocked: ${V(u).accept_blocked}` : V(m) ? "This proposal changed after it was opened. Press Refresh, then open it again." : "Loading the proposal, one moment."), Se = /* @__PURE__ */ M(() => hd(V(u)?.sources ?? []));
	Ui(async () => {
		await ae();
		let e = Q.openReviewPattern;
		e !== null && (Q.openReviewPattern = null, await oe(e));
	});
	var Ce = rf(), Te = L(Ce), Ee = R(Te), De = z(Te, 2), Oe = I(De), ke = I(Oe), Ae = R(z(I(ke), 2), !0);
	j(ke);
	var je = z(ke, 2), Me = I(je), Ne = (e) => {
		W(e, Ed());
	}, Pe = (e) => {
		var t = kd();
		q(t, 21, () => V(i), (e) => e.pattern, (e, t) => {
			var n = Od(), r = I(n);
			let i;
			var a = I(r), o = I(a), s = R(z(o, 2), !0);
			j(a);
			var c = z(a, 2), l = I(c), u = R(l, !0), d = z(l, 2), p = (e) => {
				W(e, Dd());
			};
			K(d, (e) => {
				V(t).status === "retired" && e(p);
			});
			var m = z(d, 2), h = R(m, !0), g = R(z(m, 2), !0);
			j(c), j(r), j(n), B((e, n) => {
				i = J(r, 1, "row", null, i, { selected: V(t).pattern === V(f) }), Y(r, "aria-selected", V(t).pattern === V(f)), r.disabled = V(w), J(o, 1, `dot ${V(t).status === "retired" ? "warn" : "ok"}`), G(s, V(t).pattern), G(u, V(t).artifact_type), G(h, e), G(g, n);
			}, [() => tc(V(t).count ?? 0, "source"), () => $s(V(t).staged_at ?? null)]), H("click", r, () => oe(V(t).pattern)), W(e, n);
		}), j(t), H("keydown", t, ce), W(e, t);
	};
	K(Me, (e) => {
		V(i).length === 0 ? e(Ne) : e(Pe, -1);
	}), j(je), j(Oe);
	var Fe = z(Oe, 2), Ie = I(Fe), Le = (e) => {
		var t = Ad(), n = I(t), r = I(n), i = I(r);
		Mc(i, {
			width: "40%",
			height: "1.4rem"
		});
		var a = z(i, 2);
		Mc(a, { height: "1rem" });
		var o = z(a, 2);
		Mc(o, { height: "1rem" }), Mc(z(o, 2), {
			width: "70%",
			height: "1rem"
		}), j(r), j(n), j(t), W(e, t);
	}, Re = (e) => {
		var t = jd(), n = I(t), r = R(I(n));
		j(n), j(t), B(() => G(r, `Could not load ${V(_).pattern ?? ""}: ${V(_).message ?? ""}`)), W(e, t);
	}, ze = (e) => {
		var t = Zd(), i = L(t), a = I(i), o = I(a), s = R(o, !0), c = z(o, 2), l = R(c, !0), f = z(c, 2), g = (e) => {
			var t = Md(), n = R(t, !0);
			B(() => G(n, V(u).artifact_path)), W(e, t);
		};
		K(f, (e) => {
			V(u).artifact_path && e(g);
		});
		var _ = z(f, 4), y = R(_, !0);
		j(a);
		var T = z(a, 2);
		let ee;
		var ne = I(T), D = (e) => {
			var t = Nd(), n = R(t);
			B(() => G(n, `This branch retires ${V(u).pattern ?? ""}. Accepting it deletes the ${V(u).artifact_type ?? ""} and records the pattern as
              retired, so the body below is empty on purpose. Read the diff.`)), W(e, t);
		};
		K(ne, (e) => {
			V(u).status === "retired" && e(D);
		});
		var re = z(ne, 2), ie = (e) => {
			var t = Ld(), n = I(t), r = R(I(n), !0);
			j(n);
			var i = z(n, 2), a = I(i), o = (e) => {
				var t = Pd(), n = z(I(t)), r = R(n, !0), i = z(n);
				j(t), B((e) => {
					G(r, V(u).proposal_evaluation.parent), G(i, ` with ${e ?? ""}.`);
				}, [() => V(u).proposal_evaluation.children.join(", ")]), W(e, t);
			}, s = (e) => {
				var t = Fd(), n = R(z(I(t)), !0);
				we(), j(t), B(() => G(n, V(u).proposal_evaluation.parent)), W(e, t);
			};
			K(a, (e) => {
				V(u).proposal_evaluation.kind === "split" ? e(o) : e(s, -1);
			});
			var c = z(a, 2), l = R(c), d = z(c, 2), f = z(I(d), 2);
			q(f, 21, () => V(u).proposal_evaluation.examples, (e) => e.id, (e, t) => {
				var n = Id(), r = I(n), i = R(r, !0), a = z(r, 2), o = R(a, !0), s = R(z(a, 2), !0);
				j(n), B((e) => {
					G(i, V(t).id), G(o, V(t).parent ? "Parent matched" : "Parent missed"), G(s, e);
				}, [() => V(t).children.length ? `Children: ${V(t).children.join(", ")}` : "No child matched"]), W(e, n);
			}), j(f), j(d), j(i), j(t), B(() => {
				G(r, V(u).proposal_evaluation.kind === "split" ? "Split evaluation" : "Proposal evaluation"), G(l, `${V(u).proposal_evaluation.overlaps.length ?? ""} frozen example(s) matched parent and child; ${V(u).proposal_evaluation.misses.length ?? ""} missed by all children. ${V(u).proposal_evaluation.recurring_sessions ?? ""} distinct recurring session(s).`);
			}), W(e, t);
		};
		K(re, (e) => {
			V(u).proposal_evaluation && e(ie);
		});
		var ae = z(re, 2), oe = (e) => {
			var t = Rd(), n = R(t);
			B(() => G(n, `Accept is blocked: ${V(u).accept_blocked ?? ""}`)), W(e, t);
		};
		K(ae, (e) => {
			V(u).accept_blocked && e(oe);
		});
		var se = z(ae, 2), ce = (e) => {
			W(e, zd());
		};
		K(se, (e) => {
			V(m) && e(ce);
		});
		var le = z(se, 2), ve = (e) => {
			var t = Hd(), n = I(t), r = R(n), i = z(n, 2), a = (e) => {
				var t = Vd();
				q(t, 21, () => V(Se).days, (e) => e.day, (e, t) => {
					var n = Bd(), r = I(n), i = R(r, !0), a = R(z(r, 2), !0);
					j(n), B((e) => {
						G(i, V(t).day), G(a, e);
					}, [() => tc(V(t).count, "reflection")]), W(e, n);
				}), j(t), W(e, t);
			};
			K(i, (e) => {
				V(x) && e(a);
			}), j(t), B((e) => {
				Y(n, "aria-expanded", V(x)), G(r, `${V(x) ? "Hide" : "Show"} ${e ?? ""}`);
			}, [() => tc(V(Se).count, "source")]), H("click", n, () => F(x, !V(x))), W(e, t);
		};
		K(le, (e) => {
			V(Se).count > 0 && e(ve);
		});
		var ye = z(le, 2), be = (e) => {
			var t = Ud(), n = I(t), r = R(n), i = z(n, 2);
			j(t), B(() => G(r, `Requested: ${V(v) ?? ""}`)), H("click", i, he), W(e, t);
		};
		K(ye, (e) => {
			V(v) && e(be);
		});
		var Ce = z(ye, 2), Te = I(Ce);
		let Ee;
		var De = z(Te, 2);
		let Oe;
		j(Ce);
		var ke = z(Ce, 2), Ae = (e) => {
			var t = Fr(), n = L(t), r = (e) => {
				var t = Wd(), n = R(t, !0);
				B(() => G(n, V(u).body)), W(e, t);
			}, i = (e) => {
				bu(e, { get text() {
					return V(u).body;
				} });
			};
			K(n, (e) => {
				V(u).artifact_type === "rule" ? e(r) : e(i, -1);
			}), W(e, t);
		}, je = (e) => {
			Td(e, { get text() {
				return V(d);
			} });
		};
		K(ke, (e) => {
			V(b) === "proposal" ? e(Ae) : e(je, -1);
		}), j(T), j(i);
		var Me = z(i, 2), Ne = I(Me), Pe = (e) => {
			var t = qd(), n = z(I(t), 2);
			at(n), Y(n, "maxlength", r);
			var i = z(n, 2), a = I(i), o = R(a), s = z(a, 4), c = (e) => {
				var t = Gd(), n = R(t);
				B(() => G(n, `Drafter is revising... ${V(E) ?? ""}s`)), W(e, t);
			}, l = (e) => {
				var t = Kd(), n = L(t), r = z(n, 2);
				B((e) => r.disabled = e, [() => V(C).trim().length === 0]), H("click", n, ge), H("click", r, _e), W(e, t);
			};
			K(s, (e) => {
				V(w) ? e(c) : e(l, -1);
			}), j(i), j(t), B(() => {
				n.disabled = V(w), G(o, `${V(C).length ?? ""} / 4000`);
			}), Fi(n, () => V(C), (e) => F(C, e)), W(e, t);
		};
		K(Ne, (e) => {
			V(S) && e(Pe);
		});
		var Fe = z(Ne, 2), Ie = I(Fe), Le = (e) => {
			var t = Jd(), n = R(t, !0);
			B(() => {
				t.disabled = !V(k), Y(t, "title", V(k) ? void 0 : V(A)), G(n, V(u).status === "retired" ? "Accept retirement" : "Accept proposal");
			}), H("click", t, ue), W(e, t);
		};
		K(Ie, (e) => {
			na || e(Le);
		});
		var Re = z(Ie, 2), ze = z(Re, 2), Be = (e) => {
			var t = Yd();
			B(() => t.disabled = V(w) || V(O) === null), H("click", t, de), W(e, t);
		};
		K(ze, (e) => {
			na || e(Be);
		});
		var Ve = z(ze, 2), He = z(Ve, 4), Ue = z(I(He), 2);
		q(Ue, 21, () => n, Yr, (e, t) => {
			var n = Xd(), r = R(n, !0), i = {};
			B(() => {
				G(r, V(t)), i !== (i = V(t)) && (n.value = (n.__value = i) ?? "");
			}), W(e, n);
		}), j(Ue), Si(Ue), j(He);
		var We = z(He, 2);
		j(Fe), j(Me), B(() => {
			G(s, V(u).pattern), G(l, V(u).artifact_type), J(_, 1, `chip ${V(xe).cls ?? ""}`, "svelte-57b3fn"), G(y, V(xe).label), ee = vi(T, "", ee, { "padding-bottom": `${V(te)}px` }), Y(Te, "aria-selected", V(b) === "proposal"), Ee = J(Te, 1, "svelte-57b3fn", null, Ee, { active: V(b) === "proposal" }), Y(De, "aria-selected", V(b) === "diff"), Oe = J(De, 1, "svelte-57b3fn", null, Oe, { active: V(b) === "diff" }), Re.disabled = V(w) || V(p) === null || V(O) === null || V(u).status === "retired", Y(Re, "title", V(u).status === "retired" ? "A retirement has no artifact to revise; reject it or rehome instead." : V(p) === null ? "Refresh this proposal before requesting changes." : void 0), Ve.disabled = V(w) || V(O) === null || V(u).live, Y(Ve, "title", V(u).live ? "This pattern is live. Reject the branch, or retire the artifact in Artifacts." : void 0), Ue.disabled = V(w), We.disabled = V(w) || V(O) === null;
		}), H("click", Te, () => F(b, "proposal")), H("click", De, () => F(b, "diff")), H("click", Re, me), H("click", Ve, fe), Ci(Ue, () => V(h), (e) => F(h, e)), H("click", We, pe), Bi(Me, "clientHeight", (e) => F(te, e)), W(e, t);
	}, Be = (e) => {
		W(e, Qd());
	};
	K(Ie, (e) => {
		V(g) ? e(Le) : V(_) ? e(Re, 1) : V(u) ? e(ze, 2) : e(Be, -1);
	}), j(Fe), j(De);
	var Ve = z(De, 2), He = I(Ve), Ue = R(z(I(He), 2), !0);
	we(4), j(He);
	var Ke = z(He, 2), qe = I(Ke), Je = (e) => {
		W(e, $d());
	}, Ye = (e) => {
		var t = nf(), n = z(L(t), 2);
		q(n, 21, () => V(s), (e) => e.pattern, (e, t) => {
			var n = tf(), i = I(n), a = I(i), o = R(a, !0), s = z(a, 2), u = R(s, !0), d = z(s, 2), f = (e) => {
				W(e, ef());
			};
			K(d, (e) => {
				V(t).hasProposal && e(f);
			}), j(i);
			var p = z(i, 2), m = R(p, !0), h = z(p, 2), g = I(h);
			Ai(g), Y(g, "maxlength", r);
			var _ = z(g, 2), v = I(_), y = (e) => {
				W(e, Pr("Working..."));
			}, b = /* @__PURE__ */ M(() => V(l).has(V(t).pattern)), x = (e) => {
				W(e, Pr("Open proposal"));
			}, S = (e) => {
				W(e, Pr("Create proposal"));
			};
			K(v, (e) => {
				V(b) ? e(y) : V(t).hasProposal ? e(x, 1) : e(S, -1);
			}), j(_), j(h), j(n), B((e, n, r, i) => {
				G(o, V(t).pattern), G(u, e), G(m, V(t).reason), ji(g, n), g.disabled = r, _.disabled = i, Y(_, "title", !V(t).hasProposal && !V(t).liveState ? "The displayed live revision is unavailable; refresh before requesting changes." : void 0);
			}, [
				() => tc(V(t).evidenceCount, "reflection"),
				() => vd(c, V(t).pattern),
				() => V(l).has(V(t).pattern) || V(t).hasProposal,
				() => V(l).has(V(t).pattern) || V(w) || !V(t).hasProposal && !V(t).liveState
			]), H("input", g, (e) => ve(V(t).pattern, e.currentTarget.value)), H("click", _, () => ye(V(t).pattern)), W(e, n);
		}), j(n), W(e, t);
	};
	K(qe, (e) => {
		V(s).length === 0 ? e(Je) : e(Ye, -1);
	}), j(Ke), j(Ve), B(() => {
		Ee.disabled = V(w), G(Ae, V(i).length), G(Ue, V(s).length);
	}), H("click", Ee, ae), W(e, Ce), Ge();
}
wr([
	"click",
	"keydown",
	"input"
]);
//#endregion
//#region ../../packages/core/src/lesson-curation-ui.ts
var sf = { observation: null }, cf = /* @__PURE__ */ new Set([
	"CURATION_CONFLICT",
	"CAPTURE_EXISTS",
	"SOURCE_CONFLICT",
	"SCOPE_CONFLICT"
]), lf = [
	"idle",
	"editing",
	"saving",
	"saved",
	"conflict",
	"unknown",
	"purged",
	"error"
], uf = [
	"saved",
	"queued",
	"archived",
	"missing",
	"changed",
	"conflict",
	"invalid",
	"purged"
], df = [
	"capture",
	"edit",
	"important",
	"acknowledge-source",
	"purge"
], ff = /^[A-Za-z0-9._:-]{1,128}$/, pf = [
	"kind",
	"quote",
	"reference",
	"quoteRedacted",
	"captureSessionId",
	"sourceConversationId",
	"sourceRowId",
	"sourceAgentId"
];
function mf() {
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
function hf(e) {
	let { draft: t, base: n } = e;
	return t === null || n === null ? !1 : t.text !== n.text || !Jp(t.source, n.source);
}
function gf(e) {
	return e.loaded !== null && e.base !== null && e.loaded.revision > e.base.revision;
}
function _f(e, t, n = sf) {
	if (!op(t)) return e;
	if (t.type === "hydrate" || t.type === "restore") return e.target !== null || e.pending !== null || e.unresolved.length > 0 || e.tombstones.length > 0 || e.tombstonesSaturated ? {
		...e,
		error: Np("activeImport")
	} : t.type === "hydrate" ? rp(e, t.snapshot) : ap(e, t.state);
	if (t.type === "disconnect") return {
		...e,
		gate: e.gate === "mismatch" ? "mismatch" : "unverified",
		needsFreshDetail: e.target !== null,
		generation: e.generation + 1,
		loaded: null,
		history: null
	};
	if (t.type === "verify-store") return qf(e, n.observation);
	if (t.type === "store-resolved") {
		if (!Gp(t.resolution)) return {
			...e,
			error: Np("resolution")
		};
		let r = n.observation;
		return !r || !Ip(r.binding, t.resolution.location) || r.installationId !== t.resolution.installation.id ? e : qf(e, r);
	}
	if (t.type === "attempt-outcome") return Xf(e, t, n.attempt);
	if (e.gate === "mismatch" && !["receipt", "rejected"].includes(t.type)) return e;
	if ([
		"loaded",
		"detail-missing",
		"history-loaded",
		"read-failed",
		"receipt",
		"rejected"
	].includes(t.type)) {
		if (!Jf(t, n)) return e;
		if (t.type === "receipt" || t.type === "rejected") {
			let r = e.pending?.requestId === t.requestId ? e.pending : e.unresolved.find((e) => e.requestId === t.requestId);
			if (!r || !Rp(r, t.target) || r === e.pending && e.pending.generation !== t.generation) return e;
			let i = Hf(r) ?? (r === e.pending ? e.expectedInstallation : null);
			if (i !== null && i !== n.result.installationId || t.type === "rejected" && t.code === "INSTALLATION_MISMATCH") return e.pending === r ? Kf(e) : e;
			if (t.type === "rejected" && Hf(r) === null) return e;
			e = Yf(e, t, n.result);
		} else {
			if (!("target" in t) || !("generation" in t) || !Nf(e, t.generation, t.target) || !Gf(e, n.observation) || e.gate === "unverified") return e;
			if (n.result.installationId !== e.expectedInstallation) return Kf(e);
		}
	}
	if ([
		"submit",
		"rebase",
		"edit-text",
		"edit-source"
	].includes(t.type) && (e.gate !== "ready" || !Gf(e, n.observation))) return {
		...e,
		error: Wp()
	};
	switch (t.type) {
		case "open-capture":
		case "open-lesson":
		case "close": return qf(Cf(e, t), n.observation);
		case "stay": return e.blocked === null ? e : {
			...e,
			blocked: null
		};
		case "discard": return qf(Tf(e), n.observation);
		case "rebase": return Ef(e);
		case "edit-text": return Df(e, t.text);
		case "edit-source": return Of(e, t.source);
		case "submit": return Af(e, t.requestId, t.intent);
		case "loaded": return Pf(e, t);
		case "detail-missing": return e.mode === "capture" ? {
			...e,
			gate: "ready",
			needsFreshDetail: !1,
			loaded: null,
			history: null,
			error: null
		} : {
			...e,
			error: Np("missingDetail")
		};
		case "history-loaded": return !Nf(e, t.generation, t.target) || !Array.isArray(t.revisions) ? e : {
			...e,
			history: t.revisions
		};
		case "read-failed": return !Nf(e, t.generation, t.target) || !up(t.code) ? e : {
			...e,
			error: {
				code: t.code,
				fields: []
			},
			phase: e.pending === null ? "error" : e.phase
		};
		case "receipt": return If(e, t);
		case "rejected": return Rf(e, t);
		default: return e;
	}
}
function vf(e, t, n = sf) {
	if (e.phase === "purged" || e.target !== null && Hp(e, e.target)) throw new La("PURGED");
	let r = e.pending;
	if (r === null || r.requestId !== t) throw new La("INVALID_INPUT", ["requestId"]);
	if (r.mutation === null) throw new La("INVALID_INPUT", ["pending"]);
	if (e.gate === "mismatch") throw new La("INSTALLATION_MISMATCH");
	if (e.gate !== "ready" || !Gf(e, n.observation) || Up(e, r)) throw new La("INSTALLATION_MISMATCH", ["authority"]);
	let i = rm(r.mutation), a = Hf(r);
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
function yf(e) {
	let t = e.target !== null && (e.mode === "existing" || e.pending !== null) && e.phase !== "purged";
	return {
		version: 4,
		expectedInstallation: t ? e.expectedInstallation : null,
		address: t && e.address ? { ...e.address } : null,
		target: t && e.target ? Zp(e.target) : null,
		mode: t ? e.mode : null,
		pendingRequestId: t && e.pending ? e.pending.requestId : null,
		pendingIdentity: t && e.pending ? Qp(e.pending) : null,
		unresolved: e.unresolved.map(Qp),
		tombstones: e.tombstones.map(Zp),
		tombstonesSaturated: e.tombstonesSaturated,
		resolutions: e.resolutions.map(qp)
	};
}
function bf(e) {
	let t = xf(e);
	return (e.gate !== "ready" || e.target !== null && Up(e, e.target)) && (t.loaded = null, t.history = null, t.base = null, t.draft = null, t.blocked = null), t.pending && (t.pending.mutation = null), t;
}
function xf(e) {
	return JSON.parse(JSON.stringify(e));
}
var Sf = class {
	#e = mf();
	#t = null;
	#n = null;
	#r = /* @__PURE__ */ new Map();
	get state() {
		return bf(this.#e);
	}
	get dirty() {
		return hf(this.#e);
	}
	get sending() {
		let e = this.#e.pending;
		if (e === null) return !1;
		for (let t of this.#r.values()) if (t.requestId === e.requestId) return !0;
		return !1;
	}
	connect(e) {
		for (let { epoch: e, ...t } of this.#r.values()) this.#i(t, { kind: "unknown" });
		this.#r.clear(), this.#t = e, this.#n = null, this.#e = _f(this.#e, { type: "disconnect" });
	}
	observe(e) {
		this.#t !== null && e.connectionEpoch === this.#t && mp(e.binding) && (e.installationId === null || ja.test(e.installationId)) && (this.#n = {
			...e,
			binding: { ...e.binding }
		}, this.#e = _f(this.#e, { type: "verify-store" }, { observation: this.#n }));
	}
	dispatch(e, t) {
		(e.type === "hydrate" || e.type === "restore" || e.type === "disconnect") && (this.#n = null), this.#e = _f(this.#e, e, {
			observation: this.#n,
			result: t
		});
	}
	prepare(e) {
		return vf(this.#e, e, { observation: this.#n });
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
			target: Zp(n),
			precondition: i,
			origin: Hf(n) ?? this.#e.expectedInstallation,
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
		op(t) && t.kind === "success" ? this.#a(i, t) : this.#i(i, op(t) ? t : { kind: "unknown" });
	}
	#i(e, t) {
		let n = {
			type: "attempt-outcome",
			generation: e.generation,
			requestId: e.requestId,
			target: Zp(e.target),
			outcome: t
		};
		this.#e = _f(this.#e, n, {
			observation: this.#n,
			attempt: e
		});
	}
	#a(e, t) {
		let n = $f(e, t.receipt), r = t.store, i = op(r) && typeof r.installationId == "string" && ja.test(r.installationId) && typeof r.locationId == "string" && Na.test(r.locationId), a = i && (e.precondition.kind === "installation" ? r.installationId === e.precondition.id : r.locationId === e.precondition.locationId);
		if (n === null || this.#t === null || !i || !a && e.origin === null) {
			this.#i(e, { kind: "unknown" });
			return;
		}
		let o = Zp(e.target), s = {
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
		this.#e = _f(this.#e, s, {
			observation: this.#n,
			result: c
		});
		let l = this.#e.pending;
		l !== null && l.requestId === e.requestId && l.generation === e.generation && this.#e.phase === "saving" && this.#i(e, { kind: "unknown" });
	}
	snapshot() {
		return yf(this.#e);
	}
	exportForRestore() {
		return xf(this.#e);
	}
};
function Cf(e, t) {
	return Sp(t) ? hf(e) ? {
		...e,
		blocked: tm(t)
	} : wf(e, t) : {
		...e,
		error: Np("navigation")
	};
}
function wf(e, t) {
	if (t.type !== "close" && e.tombstonesSaturated) return {
		...e,
		blocked: null,
		error: Pp("tombstones")
	};
	if (e.pending !== null && e.unresolved.length >= 64) return {
		...e,
		blocked: null,
		error: Pp("unresolved")
	};
	let n = e.generation + 1, r = e.pending === null ? e.unresolved : [...e.unresolved, Qp(e.pending)], i = {
		...mf(),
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
		scope: Xp(t.scope),
		binding: { ...t.binding },
		key: o
	}, c = a ? "capture" : "existing";
	if (i.expectedInstallation = Uf(s, i.resolutions), i.address = { ...t.binding }, i.needsFreshDetail = !a, Hp(i, s)) return {
		...i,
		target: s,
		mode: c,
		phase: "purged"
	};
	if (Up(i, s)) return {
		...i,
		target: s,
		mode: c,
		phase: "error",
		error: Wp()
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
function Tf(e) {
	return e.blocked === null ? e.draft === null || e.base === null || e.phase === "purged" ? e : {
		...e,
		draft: {
			text: e.base.text,
			source: e.base.source === null ? null : { ...e.base.source }
		},
		error: null,
		phase: e.pending === null ? "idle" : e.phase
	} : wf(e, e.blocked);
}
function Ef(e) {
	if (e.mode !== "existing" || e.pending !== null || e.draft === null || e.loaded === null || !gf(e)) return e;
	let t = {
		...e,
		base: Yp(e.loaded),
		error: null
	};
	return {
		...t,
		phase: hf(t) ? "editing" : "idle"
	};
}
function Df(e, t) {
	return e.draft === null || e.phase === "purged" ? e : typeof t != "string" || !Ba(t) || Ra(t) > 65536 ? {
		...e,
		error: Np("text")
	} : kf({
		...e,
		draft: {
			...e.draft,
			text: t
		},
		error: null
	});
}
function Of(e, t) {
	return e.mode !== "capture" || e.draft === null || e.pending !== null || e.phase === "purged" ? e : xp(t) ? kf({
		...e,
		draft: {
			...e.draft,
			source: { ...t }
		},
		error: null
	}) : {
		...e,
		error: Np("source")
	};
}
function kf(e) {
	return e.pending === null ? {
		...e,
		phase: hf(e) ? "editing" : "idle"
	} : e;
}
function Af(e, t, n) {
	if (e.pending !== null || e.phase === "purged" || e.blocked !== null) return e;
	if (e.target === null) return {
		...e,
		error: Np("target")
	};
	if (Hp(e, e.target)) return {
		...e,
		error: {
			code: "PURGED",
			fields: []
		}
	};
	if (Up(e, e.target)) return {
		...e,
		error: Wp()
	};
	if (typeof t != "string" || !Ma.test(t) || e.unresolved.some((e) => e.requestId === t)) return {
		...e,
		error: Np("requestId")
	};
	let r = jf(e, n);
	if ("problems" in r) return {
		...e,
		error: {
			code: "INVALID_INPUT",
			fields: r.problems
		}
	};
	let i = e.expectedInstallation === null ? e.target : {
		scope: Xp(e.target.scope),
		key: { ...e.target.key },
		binding: {
			kind: "installation",
			id: e.expectedInstallation
		}
	}, a = {
		requestId: t,
		binding: { ...i.binding },
		scope: Xp(i.scope),
		key: { ...i.key },
		expectedRevision: r.expectedRevision,
		change: r.change
	};
	if (Ra(JSON.stringify(a)) > 16384) return {
		...e,
		error: Np("$")
	};
	let o = {
		...Qp({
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
function jf(e, t) {
	if (!op(t)) return { problems: ["intent"] };
	let { base: n, draft: r, mode: i } = e;
	if (t.kind === "save") {
		if (r === null || n === null) return { problems: ["draft"] };
		let e = Mf(r.text, "text", Ea);
		if (i === "capture") {
			let t = r.source;
			return t === null ? { problems: ["source"] } : (e.push(...Mf(t.quote, "source.quote", Da)), e.push(...Mf(t.reference, "source.reference", Oa)), t.quote === null && t.reference === null && e.push("source"), e.length > 0 ? { problems: e } : {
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
function Mf(e, t, n) {
	return e === null || Ba(e) && Va(e) && Ra(e) <= n ? [] : [t];
}
function Nf(e, t, n) {
	return t === e.generation && e.target !== null && e.phase !== "purged" && (e.gate === "ready" || e.gate === "reading") && Bp(e, n, e.target) && !Hp(e, e.target) && !Up(e, e.target);
}
function Pf(e, t) {
	if (!Nf(e, t.generation, t.target) || !e.target) return e;
	let n = t.view;
	if (!op(n) || !cp(n.revision)) return e;
	if (!Fp(n.key, e.target.key)) return Ff(e, "INVALID_INPUT", "view.key");
	if (!Lp(n.scope, e.target.scope)) return Ff(e, "SCOPE_CONFLICT", "view.scope");
	if (n.sourceStatus === "purged") return ep(e, e.target);
	let r = Math.max(e.loaded?.revision ?? -1, e.base?.revision ?? -1);
	if (n.revision < r) return e;
	if (e.base === null || e.pending === null && !hf(e)) {
		let t = Yp(n);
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
function Ff(e, t, n) {
	return {
		...e,
		error: {
			code: t,
			fields: [n]
		},
		phase: e.pending === null ? "error" : e.phase
	};
}
function If(e, t) {
	let n = t.receipt;
	if (!op(n) || n.requestId !== t.requestId) return e;
	let r = e.pending, i = r !== null && t.generation === r.generation && r.requestId === t.requestId && Bp(e, t.target, r), a = Bf(e, t.requestId, t.target) >= 0;
	return !i && !a ? e : n.state !== "unknown" && !Fp(op(t.target) ? t.target.key : null, n.key) ? i ? Ff(e, "INVALID_INPUT", "receipt.key") : {
		...e,
		error: Np("receipt.key")
	} : a ? zf(e, t.requestId, t.target, n) ?? e : r === null ? e : n.state === "unknown" ? {
		...e,
		phase: "unknown",
		error: null
	} : n.state === "purged" ? ep(e, r) : n.state !== "committed" || !cp(n.revision) ? e : Lf(e, r, n.revision);
}
function Lf(e, t, n) {
	let r = t.mutation?.change ?? null;
	if (r?.kind === "purge") return ep(e, t);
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
		phase: hf(o) ? "editing" : "saved"
	};
}
function Rf(e, t) {
	if (!up(t.code)) return e;
	let n = zf(e, t.requestId, t.target, t.code === "PURGED" ? "purged" : "rejected");
	if (n !== null) return n;
	let r = e.pending;
	if (r === null || t.generation !== r.generation || r.requestId !== t.requestId || !Bp(e, t.target, r)) return e;
	if (t.code === "PURGED") return ep(e, r);
	let i = Array.isArray(t.fields) ? t.fields.filter((e) => typeof e == "string") : [];
	return {
		...e,
		pending: null,
		phase: cf.has(t.code) ? "conflict" : "error",
		error: {
			code: t.code,
			fields: i
		}
	};
}
function zf(e, t, n, r) {
	let i = Bf(e, t, n);
	if (i < 0) return null;
	if (r !== "purged" && r !== "rejected" && r.state === "unknown") return e;
	let a = e.unresolved[i], o = {
		...e,
		unresolved: e.unresolved.filter((e, t) => t !== i)
	};
	if (!(r === "purged" || typeof r == "object" && r.state === "purged")) return o;
	if (o.target !== null && o.phase !== "purged") {
		if (Vp(o, o.target, a)) return ep(o, a);
		if (Fp(o.target.key, a.key) && zp(o.target, a) === "unknown") return tp(Vf(o), a);
	}
	return tp(o, a);
}
function Bf(e, t, n) {
	return e.unresolved.findIndex((r) => r.requestId === t && Bp(e, n, r));
}
function Vf(e) {
	return {
		...e,
		gate: e.gate === "mismatch" ? "mismatch" : "unverified",
		needsFreshDetail: !0,
		loaded: null,
		history: null,
		blocked: null,
		phase: "error",
		error: Wp()
	};
}
function Hf(e) {
	return e.binding.kind === "installation" ? e.binding.id : e.installationId ?? null;
}
function Uf(e, t) {
	return e ? Hf(e) ?? t.find((t) => Ip(t.location, e.binding))?.installation.id ?? null : null;
}
function Wf(e, t) {
	return Ip(t.binding, e.binding) || Hf(e) !== null && Hf(e) === t.installationId;
}
function Gf(e, t) {
	return t !== null && e.target !== null && (Wf(e.target, t) || e.address !== null && Ip(t.binding, e.address)) && t.installationId === e.expectedInstallation;
}
function Kf(e) {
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
function qf(e, t) {
	if (!t || !e.target || e.phase === "purged" || !(Wf(e.target, t) || e.address !== null && Ip(t.binding, e.address))) return e;
	let n = e.expectedInstallation ?? Uf(e.target, e.resolutions);
	if (n !== null && t.installationId !== n) return Kf({
		...e,
		expectedInstallation: n
	});
	if (e.pending !== null && Hf(e.pending) === null && t.installationId !== null || n === null && e.mode === "existing" && e.base !== null) return {
		...e,
		gate: "unverified",
		loaded: null,
		history: null,
		error: Wp()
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
	return Hp(a, r) ? ep(a, r) : Up(a, r) ? {
		...a,
		error: Wp()
	} : {
		...a,
		error: i ? null : e.error
	};
}
function Jf(e, t) {
	let n = t.result;
	return !n || !t.observation || n.connectionEpoch !== t.observation.connectionEpoch || !("target" in e) || !("generation" in e) || n.generation !== e.generation || !Rp(n.target, e.target) ? !1 : "requestId" in e ? n.requestId === e.requestId && n.operation !== "read" : n.requestId === void 0 && n.operation === "read";
}
function Yf(e, t, n) {
	if (t.type !== "receipt" || n.installationId === null || t.receipt.requestId !== t.requestId || (t.receipt.state === "unknown" ? n.operation !== "mutation" : !Fp(t.receipt.key, t.target.key))) return e;
	let r = (e) => e.requestId === t.requestId && Rp(e, t.target) && Hf(e) === null ? {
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
function Xf(e, t, n) {
	if (!n || n.generation !== t.generation || n.requestId !== t.requestId || !Rp(n.target, t.target)) return e;
	let r = e.pending;
	if (r === null || r.requestId !== t.requestId || r.generation !== t.generation || !Rp(r, t.target)) return e;
	let i = t.outcome;
	if (!op(i) || i.kind !== "refused" || typeof i.code != "string" || !Za.has(i.code)) return Zf(e);
	let a = i.code, o = Qf(a, Array.isArray(i.fields) ? i.fields.filter((e) => typeof e == "string" && e.length <= 128).slice(0, 32) : []), s = n.origin;
	return n.afterUnknown || e.phase === "unknown" ? a === "INSTALLATION_MISMATCH" && s !== null ? {
		...Kf(e),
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
		...Kf(e),
		pending: null,
		phase: "error"
	} : a === "PURGED" ? s !== null && n.precondition.kind === "installation" && n.precondition.id === s ? ep(e, r) : Zf(e) : e.gate === "mismatch" ? {
		...e,
		pending: null,
		phase: "error"
	} : {
		...e,
		pending: null,
		phase: cf.has(a) ? "conflict" : "error",
		error: o
	};
}
function Zf(e) {
	let t = e.gate === "mismatch" || e.error?.code === "STORE_UNRESOLVED" || e.error?.code === "INSTALLATION_MISMATCH";
	return {
		...e,
		phase: "unknown",
		error: t ? e.error : null
	};
}
function Qf(e, t) {
	return up(e) ? {
		code: e,
		fields: t
	} : {
		code: "INVALID_INPUT",
		fields: ["request"]
	};
}
function $f(e, t) {
	if (!op(t) || t.requestId !== e.requestId) return null;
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
	if (t.state !== "completed" || !op(i) || typeof t.payloadHash != "string" || !cp(i.revision) || typeof i.changed != "boolean" || !op(i.key)) return null;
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
function ep(e, t) {
	return tp({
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
function tp(e, t) {
	return Hp(e, t) ? e : e.tombstones.length >= 256 ? {
		...e,
		tombstonesSaturated: !0,
		error: Pp("tombstones")
	} : {
		...e,
		tombstones: [...e.tombstones, Zp(t)]
	};
}
var np = [
	"version",
	"target",
	"mode",
	"pendingRequestId",
	"unresolved",
	"tombstones",
	"tombstonesSaturated",
	"resolutions"
];
function rp(e, t) {
	let n = {
		...e,
		error: Np("snapshot")
	};
	if (!op(t) || !sp(t, t.version === 4 ? [
		...np,
		"expectedInstallation",
		"pendingIdentity",
		"address"
	] : np) || t.version !== 3 && t.version !== 4 || typeof t.tombstonesSaturated != "boolean") return n;
	let r = Kp(t.resolutions);
	if (r === null) return n;
	let i = t.target;
	if (i !== null && !vp(i)) return n;
	let a = t.version === 4 ? t.expectedInstallation : Uf(i, r);
	if (!yp(a, i)) return n;
	let o = t.version === 4 ? t.address : i?.binding ?? null;
	if ((i === null ? o !== null : !mp(o)) || !bp(t.mode, i)) return n;
	let s = t.pendingRequestId;
	if (s !== null && (i === null || !lp(s)) || t.version === 4 && s === null && t.pendingIdentity !== null || i !== null && t.mode === "capture" && s === null) return n;
	let c = jp(t.unresolved), l = Mp(t.tombstones);
	if (c === null || l === null || s !== null && c.some((e) => e.requestId === s)) return n;
	let u = e.generation + 1, d = {
		...mf(),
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
	if (Hp(d, i)) return n;
	let f = Zp(i), p = t.version === 4 ? t.pendingIdentity : s === null ? null : {
		requestId: s,
		...f
	};
	if (s === null ? p !== null : !Op(p) || p.requestId !== s || !Rp(p, f)) return n;
	let m = p === null ? null : {
		...Qp(p),
		generation: u,
		mutation: null
	};
	if (m !== null && a !== null && Hf(m) !== null && Hf(m) !== a) return n;
	let h = {
		...d,
		target: f,
		mode: t.mode,
		pending: m
	};
	return Up(h, f) ? {
		...h,
		phase: m ? "unknown" : "error",
		error: Wp()
	} : {
		...h,
		phase: m ? "unknown" : "idle"
	};
}
var ip = [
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
function ap(e, t) {
	let n = {
		...e,
		error: Np("state")
	};
	if (!op(t) || !sp(t, Object.hasOwn(t, "gate") ? [
		...ip,
		"gate",
		"needsFreshDetail",
		"expectedInstallation",
		"address"
	] : ip)) return n;
	let r = t;
	if (!cp(r.generation) || !lf.includes(r.phase) || typeof r.tombstonesSaturated != "boolean" || r.target !== null && !vp(r.target)) return n;
	let i = r.target;
	if (!bp(r.mode, i)) return n;
	let a = jp(r.unresolved), o = Mp(r.tombstones), s = Kp(r.resolutions);
	if (a === null || o === null || s === null) return n;
	let c = Object.hasOwn(r, "expectedInstallation") ? r.expectedInstallation : Uf(i, s);
	if (!yp(c, i)) return n;
	let l = Object.hasOwn(r, "address") ? r.address : i?.binding ?? null;
	if ((i === null ? l !== null : !mp(l)) || r.loaded !== null && (i === null || !Cp(r.loaded) || !Fp(r.loaded.key, i.key) || !Lp(r.loaded.scope, i.scope)) || r.history !== null && !(i !== null && Array.isArray(r.history) && r.history.every(wp)) || r.base !== null && !Tp(r.base, r.mode) || r.draft !== null && !Ep(r.draft, r.mode) || r.draft !== null && r.base === null || r.blocked !== null && !Sp(r.blocked) || r.error !== null && !Dp(r.error) || r.pending !== null && !(i !== null && kp(r.pending, i))) return n;
	let u = r.pending;
	if (u !== null && c !== null && Hf(u) !== null && Hf(u) !== c || u !== null && a.some((e) => e.requestId === u.requestId)) return n;
	let d = r.phase === "purged";
	if (d && (r.draft !== null || r.base !== null || r.loaded !== null || r.history !== null || r.pending !== null)) return n;
	let f = {
		...mf(),
		tombstones: o,
		unresolved: a,
		resolutions: s
	};
	if (d) {
		if (i === null || !Hp(f, i) && !o.some((e) => Rp(e, i)) && !r.tombstonesSaturated) return n;
	} else if (i !== null && Hp(f, i)) return n;
	let p = Math.max(e.generation, r.generation) + 1, m = u === null ? null : {
		...Qp(u),
		generation: p,
		mutation: null
	}, h = r.error;
	return {
		generation: p,
		gate: "unverified",
		needsFreshDetail: i !== null,
		expectedInstallation: c,
		address: l === null ? null : { ...l },
		target: i === null ? null : Zp(i),
		mode: r.mode,
		loaded: null,
		history: null,
		base: r.base === null ? null : $p(r.base),
		draft: r.draft === null ? null : em(r.draft),
		pending: m,
		unresolved: a,
		tombstones: o,
		tombstonesSaturated: r.tombstonesSaturated,
		resolutions: s,
		blocked: r.blocked === null ? null : tm(r.blocked),
		phase: m === null ? r.phase : "unknown",
		error: i !== null && !d && Up(f, i) ? Wp() : h === null ? null : {
			code: h.code,
			fields: [...h.fields]
		}
	};
}
function op(e) {
	if (typeof e != "object" || !e || Array.isArray(e)) return !1;
	let t = Object.getPrototypeOf(e);
	return t === Object.prototype || t === null;
}
function sp(e, t) {
	return op(e) ? Object.keys(e).length === t.length && t.every((t) => Object.hasOwn(e, t)) : !1;
}
function cp(e) {
	return typeof e == "number" && Number.isSafeInteger(e) && e >= 0;
}
function lp(e) {
	return typeof e == "string" && Ma.test(e);
}
function up(e) {
	return typeof e == "string" && Fa.includes(e);
}
function dp(e) {
	return e === null || typeof e == "string" && Na.test(e);
}
function fp(e) {
	return e === null || typeof e == "string";
}
function pp(e) {
	if (!sp(e, ["world", "project"]) || typeof e.world != "string" || !Ta.test(e.world)) return !1;
	let t = e.project;
	return sp(t, ["kind", "id"]) ? t.kind === "project" && typeof t.id == "string" && Pa.test(t.id) : sp(t, ["kind"]) && (t.kind === "world" || t.kind === "unresolved");
}
function mp(e) {
	return !sp(e, ["kind", "id"]) || typeof e.id != "string" ? !1 : e.kind === "installation" ? ja.test(e.id) : e.kind === "location" && Na.test(e.id);
}
function hp(e) {
	if (!sp(e, [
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
function gp(e) {
	return pp(e.scope) && mp(e.binding) && hp(e.key) && e.key.world === e.scope.world;
}
function _p(e, t) {
	if (!op(e)) return !1;
	let n = Object.hasOwn(e, "installationId");
	return n && (typeof e.installationId != "string" || !ja.test(e.installationId)) || n && op(e.binding) && e.binding.kind === "installation" && e.installationId !== e.binding.id ? !1 : sp(e, n ? [...t, "installationId"] : t);
}
function vp(e) {
	return _p(e, [
		"scope",
		"binding",
		"key"
	]) && gp(e);
}
function yp(e, t) {
	if (e !== null && (typeof e != "string" || !ja.test(e))) return !1;
	if (t === null) return e === null;
	let n = Hf(t);
	return n === null || e === n;
}
function bp(e, t) {
	return t === null ? e === null : e === "existing" || e === "capture" && t.key.kind === "capture";
}
function xp(e) {
	if (!sp(e, pf) || e.kind !== "native_selection" && e.kind !== "explicit_quote" || typeof e.quoteRedacted != "boolean") return !1;
	let t = (e, t) => e === null || typeof e == "string" && Ba(e) && Ra(e) <= t;
	return !t(e.quote, 4e3) || !t(e.reference, 1e3) ? !1 : [
		e.captureSessionId,
		e.sourceConversationId,
		e.sourceRowId,
		e.sourceAgentId
	].every((e) => e === null || typeof e == "string" && ff.test(e));
}
function Sp(e) {
	return op(e) ? e.type === "close" ? sp(e, ["type"]) : e.type === "open-lesson" ? sp(e, [
		"type",
		"scope",
		"binding",
		"key"
	]) && gp(e) : e.type === "open-capture" && sp(e, [
		"type",
		"scope",
		"binding",
		"recordId",
		"source"
	]) && pp(e.scope) && mp(e.binding) && typeof e.recordId == "string" && ja.test(e.recordId) && xp(e.source) : !1;
}
function Cp(e) {
	return sp(e, [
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
	]) && hp(e.key) && pp(e.scope) && cp(e.revision) && typeof e.important == "boolean" && fp(e.effectiveText) && fp(e.originalText) && (e.source === null || xp(e.source)) && uf.includes(e.sourceStatus) && dp(e.sourceDigest) && dp(e.baselineDigest) && fp(e.relatedPattern) && typeof e.created == "string" && typeof e.updated == "string";
}
function wp(e) {
	return sp(e, [
		"revision",
		"kind",
		"at",
		"text",
		"important",
		"oldSourceDigest",
		"newSourceDigest"
	]) && cp(e.revision) && df.includes(e.kind) && typeof e.at == "string" && fp(e.text) && (e.important === null || typeof e.important == "boolean") && dp(e.oldSourceDigest) && dp(e.newSourceDigest);
}
function Tp(e, t) {
	return !sp(e, [
		"revision",
		"text",
		"important",
		"source"
	]) || !cp(e.revision) || typeof e.text != "string" || typeof e.important != "boolean" ? !1 : e.source === null || t === "capture" && xp(e.source);
}
function Ep(e, t) {
	return !sp(e, ["text", "source"]) || typeof e.text != "string" || !Ba(e.text) || Ra(e.text) > 65536 ? !1 : e.source === null || t === "capture" && xp(e.source);
}
function Dp(e) {
	return sp(e, ["code", "fields"]) && (up(e.code) || e.code === "EDITOR_SATURATED" || e.code === "STORE_UNRESOLVED") && Array.isArray(e.fields) && e.fields.length <= 32 && e.fields.every((e) => typeof e == "string" && e.length <= 128);
}
function Op(e, t = []) {
	return _p(e, [
		"requestId",
		"binding",
		"scope",
		"key",
		...t
	]) && lp(e.requestId) && gp(e);
}
function kp(e, t) {
	if (!Op(e, ["generation", "mutation"])) return !1;
	let n = e;
	return !cp(n.generation) || !Rp(n, t) ? !1 : n.mutation === null || Ap(n.mutation, n.requestId, t);
}
function Ap(e, t, n) {
	if (!sp(e, [
		"requestId",
		"binding",
		"scope",
		"key",
		"expectedRevision",
		"change"
	]) || e.requestId !== t || !cp(e.expectedRevision) || !gp(e) || !Rp(e, n)) return !1;
	let r = e.change;
	if (!op(r)) return !1;
	switch (r.kind) {
		case "capture": return sp(r, [
			"kind",
			"text",
			"source"
		]) && typeof r.text == "string" && xp(r.source);
		case "edit": return sp(r, ["kind", "text"]) && typeof r.text == "string";
		case "important": return sp(r, ["kind", "value"]) && typeof r.value == "boolean";
		case "acknowledge-source": return sp(r, ["kind", "digest"]) && typeof r.digest == "string" && Na.test(r.digest);
		case "purge": return sp(r, ["kind", "confirmed"]) && r.confirmed === !0;
		default: return !1;
	}
}
function jp(e) {
	if (!Array.isArray(e) || e.length > 64 || !e.every((e) => Op(e))) return null;
	let t = e;
	return new Set(t.map((e) => e.requestId)).size === t.length ? t.map(Qp) : null;
}
function Mp(e) {
	return !Array.isArray(e) || e.length > 256 || !e.every((e) => vp(e)) ? null : e.map(Zp);
}
function Np(e) {
	return {
		code: "INVALID_INPUT",
		fields: [e]
	};
}
function Pp(e) {
	return {
		code: "EDITOR_SATURATED",
		fields: [e]
	};
}
function Fp(e, t) {
	return op(e) && e.world === t.world && e.kind === t.kind && e.id === t.id;
}
function Ip(e, t) {
	return op(e) && e.kind === t.kind && e.id === t.id;
}
function Lp(e, t) {
	if (!op(e) || e.world !== t.world || !op(e.project)) return !1;
	let n = e.project;
	return n.kind === t.project.kind ? t.project.kind !== "project" || n.id === t.project.id : !1;
}
function Rp(e, t) {
	return op(e) && Ip(e.binding, t.binding) && Lp(e.scope, t.scope) && Fp(e.key, t.key);
}
function zp(e, t) {
	let n = Hf(e), r = Hf(t);
	return n !== null && r !== null ? n === r ? "same" : "distinct" : "unknown";
}
function Bp(e, t, n) {
	return Rp(t, n);
}
function Vp(e, t, n) {
	return Fp(t.key, n.key) && zp(t, n) === "same";
}
function Hp(e, t) {
	return e.tombstones.some((n) => Vp(e, n, t));
}
function Up(e, t) {
	return [...e.tombstones, ...e.unresolved].some((e) => Fp(e.key, t.key) && zp(e, t) === "unknown");
}
function Wp() {
	return {
		code: "STORE_UNRESOLVED",
		fields: ["binding"]
	};
}
function Gp(e) {
	return sp(e, ["location", "installation"]) && mp(e.location) && e.location.kind === "location" && mp(e.installation) && e.installation.kind === "installation";
}
function Kp(e) {
	if (!Array.isArray(e) || e.length > 64 || !e.every(Gp)) return null;
	let t = e;
	return new Set(t.map((e) => e.location.id)).size === t.length ? t.map(qp) : null;
}
function qp(e) {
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
function Jp(e, t) {
	return e === null || t === null ? e === t : pf.every((n) => e[n] === t[n]);
}
function Yp(e) {
	return {
		revision: e.revision,
		text: e.effectiveText ?? e.originalText ?? "",
		important: e.important,
		source: null
	};
}
function Xp(e) {
	return {
		world: e.world,
		project: { ...e.project }
	};
}
function Zp(e) {
	return {
		scope: Xp(e.scope),
		binding: { ...e.binding },
		key: { ...e.key },
		...e.installationId === void 0 ? {} : { installationId: e.installationId }
	};
}
function Qp(e) {
	return {
		requestId: e.requestId,
		...Zp(e)
	};
}
function $p(e) {
	return {
		...e,
		source: e.source === null ? null : { ...e.source }
	};
}
function em(e) {
	return {
		text: e.text,
		source: e.source === null ? null : { ...e.source }
	};
}
function tm(e) {
	return e.type === "close" ? { type: "close" } : e.type === "open-lesson" ? {
		type: "open-lesson",
		scope: Xp(e.scope),
		binding: { ...e.binding },
		key: { ...e.key }
	} : {
		type: "open-capture",
		scope: Xp(e.scope),
		binding: { ...e.binding },
		recordId: e.recordId,
		source: { ...e.source }
	};
}
function nm(e) {
	return e.kind === "capture" ? {
		...e,
		source: { ...e.source }
	} : { ...e };
}
function rm(e) {
	return {
		requestId: e.requestId,
		binding: { ...e.binding },
		scope: Xp(e.scope),
		key: { ...e.key },
		expectedRevision: e.expectedRevision,
		change: nm(e.change)
	};
}
//#endregion
//#region src/lib/curated-session.ts
function im(e, t) {
	return e.world === t.world && e.kind === t.kind && e.id === t.id;
}
function am(e, t) {
	return e.kind === t.kind && (e.kind !== "project" || e.id === t.id);
}
var om = (e) => e.binding.kind === "installation" ? e.binding.id : e.installationId ?? null, sm = class {
	world;
	#e;
	#t;
	#n = !0;
	#r;
	#i = new Sf();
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
		let t = om(e) ?? this.#i.state.expectedInstallation;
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
		return n === null && r !== null && om(r) === null && e !== null ? {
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
		if (!i.ok) return i.stale || this.#x({ handshakeError: cm(i.error) }), !1;
		let a = i.value;
		if (a.state === "error") return this.#x({ handshakeError: `Curation storage is unavailable (${a.code}).` }), !1;
		let o = a.state === "ready" ? `installation:${a.installationId}` : `location:${a.locationId}`, s = await this.#E("lessons.projects", {
			world: this.world,
			binding: o
		}, (e) => Ro(e, Uo), n);
		if (!s.ok) return s.stale || this.#x({ handshakeError: cm(s.error) }), !1;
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
				this.#v = null, this.#y = null, e !== null && this.view.project === null && this.view.choices.some((t) => am(t.scope.project, e)) && this.chooseProject(e);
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
				n !== null && this.view.choices.some((e) => am(e.scope.project, n)) && this.chooseProject(n);
			});
		});
	}
	chooseProject(e) {
		let t = this.#i.state.target;
		if (t !== null && (e === null || !am(t.scope.project, e)) && !this.#P()) return this.#F();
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
		t !== null && n !== null && am(t, n) || (t !== null || n !== null) && this.requestEditorChange(() => {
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
				listError: cm(o.error),
				listStale: this.view.block === null && this.view.listReadAt !== null
			});
			return;
		}
		let s = o.value;
		if (this.view.block === null && s.store.installationId === this.#_) {
			if (!s.value.items.every((e) => e.key.world === this.world && e.scope.world === this.world && am(e.scope.project, t))) {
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
		return this.view.choices.find((t) => t.scope.world === e.world && am(t.scope.project, e.project))?.label ?? ho(e.project);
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
			detailError: cm(s.error),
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
		let u = this.view.extras, d = u !== null && im(u.key, c.value.lesson.key) && u.revision === c.value.lesson.revision && u.history !== null && !u.historyError;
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
			return i === this.#l && n !== null && n.readSeq === e && im(n.key, t) && (r === null || n.historyCursor === r);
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
		if (e === null || e.historyCursor === null || t === null || !im(t.key, e.key)) return;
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
		let n = this.view.store === null && this.#f > 0, r = t.expectedInstallation ?? om(t.target), i = t.phase === "purged";
		if (t.gate === "mismatch") {
			if (!e && this.#i.dirty) return !1;
			let t = new Sf(), n = `web-${this.#e.uuid()}`;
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
		let e = this.#i.state.target, t = e === null ? null : om(e) ?? this.#i.state.expectedInstallation;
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
		if (r === null || !im(r.key, e)) return this.#T(), this.#F();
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
			r.stale || n({ routeError: cm(r.error) });
			return;
		}
		let i = r.value.value;
		if (i === null) return n({ routeError: "No lesson with this ID in this installation." });
		let a = this.view.project;
		(a === null || !am(a, i.project)) && this.chooseProject(i.project), this.#L(e.key, i);
	}
	#R(e) {
		let t = this.view.editor.target;
		if (t === null || !im(t.key, e.key)) return !1;
		let n = om(t) ?? this.view.editor.expectedInstallation;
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
		let n = t.scope.project, r = this.view.choices.find((e) => am(e.scope.project, n));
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
			this.#n && t === this.#i && i === this.#h && a === this.#d && this.view.purgeCheck === "pending" && e.phase === "purged" && e.target !== null && im(e.target.key, r.key) && am(e.target.scope.project, r.scope.project) && e.expectedInstallation === n.expectedInstallation && this.#x({ purgeCheck: "unavailable" });
			return;
		}
		let c = n.expectedInstallation, l = s.ok ? s.value : null, u = l !== null && l.value !== null && l.value.lesson.sourceStatus === "purged" && im(l.value.lesson.key, r.key) && (c === null || l.store.installationId === c);
		if (this.#x({ purgeCheck: u ? "verified" : "unavailable" }), u) {
			let e = this.view.items.filter((e) => !im(e.key, r.key));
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
			return this.#n && e === this.#i && r === this.#r && i === this.#p && a === this.#_ && this.view.block === null && o.generation === n && t !== null && o.target !== null && im(o.target.key, t.key) && am(o.target.scope.project, t.scope.project);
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
		}, r = this.#r, i = ++this.#u, a = om(t), o = a === null ? t.binding : {
			kind: "installation",
			id: a
		}, s = await this.#E("lessons.receipt", {
			key: Ja(t.key),
			project: ho(t.scope.project),
			binding: mo(o),
			requestId: t.requestId
		}, (e) => Ro(e, (e) => Wo(e, t.requestId)), () => i === this.#u && e.state.pending?.requestId === t.requestId);
		if (!s.ok) {
			s.stale || this.#S(`Could not check the earlier save: ${cm(s.error)} Its outcome is still unknown.`, "error");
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
		if (n.kind === "record" && !(t !== null && im(t.key, n.key) && om(t) === n.installationId)) {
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
			e !== null && this.view.choices.some((t) => am(t.scope.project, e)) && this.chooseProject(e);
		}
	}
	dispose() {
		fs(this.#e.storage, this.world, this.#t, this.#i.snapshot()), this.#n = !1, this.#p++, this.#a.clear();
	}
};
function cm(e) {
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
function lm(e, t = []) {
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
var um = /* @__PURE__ */ U("<span class=\"badge mono curated__installation svelte-bhg3vl\" title=\"SIL installation\"> </span>"), dm = /* @__PURE__ */ U("<span class=\"badge\">no saved lessons yet</span>"), fm = /* @__PURE__ */ U("<div class=\"notice error\" role=\"alert\"> <button class=\"small svelte-bhg3vl\">Try again</button></div>"), pm = /* @__PURE__ */ U("<p class=\"muted small-note svelte-bhg3vl\">This tab cannot remember pending saves across a reload. Unsaved wording is never kept on reload.</p>"), mm = /* @__PURE__ */ U("<button class=\"small svelte-bhg3vl\"> </button>"), hm = /* @__PURE__ */ U("<div class=\"notice warn\" role=\"status\">This lesson link belongs to world <strong> </strong> <!></div>"), gm = /* @__PURE__ */ U("<div class=\"notice error\" role=\"alert\"> </div>"), _m = /* @__PURE__ */ U("<button class=\"svelte-bhg3vl\">Check the earlier save</button>"), vm = /* @__PURE__ */ U("<button class=\"danger svelte-bhg3vl\"> </button>"), ym = /* @__PURE__ */ U("<p class=\"small-note svelte-bhg3vl\">Browsing the other installation keeps the earlier request IDs for later checks. Unsent wording is dropped after you confirm.</p>"), bm = /* @__PURE__ */ U("<div class=\"notice error curated__block\" role=\"alert\"><p><!></p> <div class=\"actions\"><button class=\"svelte-bhg3vl\">Check again</button> <!> <!></div> <!></div>"), xm = /* @__PURE__ */ U("<option> </option>"), Sm = /* @__PURE__ */ U("<p class=\"muted small-note svelte-bhg3vl\">Archived lessons were already delivered. Archiving is not deletion or retirement.</p>"), Cm = /* @__PURE__ */ U("<button class=\"primary svelte-bhg3vl\">New lesson</button>"), wm = /* @__PURE__ */ U("<span class=\"muted\" aria-live=\"polite\">Loading</span>"), Tm = /* @__PURE__ */ U("<p class=\"muted\">Choose a project to see its curated lessons.</p>"), Em = /* @__PURE__ */ U("<div class=\"notice warn\" role=\"status\"> </div>"), Dm = /* @__PURE__ */ U("<p class=\"muted small-note svelte-bhg3vl\" aria-live=\"polite\"> </p>"), Om = /* @__PURE__ */ U("<p class=\"muted\">No lessons here.</p>"), km = /* @__PURE__ */ U("<span class=\"chip warn\">important</span>"), Am = /* @__PURE__ */ U("<li class=\"svelte-bhg3vl\"><button class=\"curated__item svelte-bhg3vl\"><span class=\"row__title svelte-bhg3vl\"><!> <span> </span> <span class=\"muted\"> </span></span> <span class=\"lesson-text lesson-text--clamped\"> </span></button></li>"), jm = /* @__PURE__ */ U("<div class=\"actions\"><button class=\"svelte-bhg3vl\">Load more</button></div>"), Mm = /* @__PURE__ */ U("<ul class=\"list curated__list svelte-bhg3vl\"></ul> <!>", 1), Nm = /* @__PURE__ */ U("<!> <!> <!>", 1), Pm = /* @__PURE__ */ U("<div class=\"notice warn curated__prompt svelte-bhg3vl\" role=\"alertdialog\" aria-labelledby=\"curated-leave-text\"><p id=\"curated-leave-text\"><!></p> <div class=\"actions\"><button class=\"svelte-bhg3vl\">Stay</button> <button class=\"danger svelte-bhg3vl\"> </button></div></div>"), Fm = /* @__PURE__ */ U("<p role=\"status\" aria-live=\"polite\"> </p>"), Im = /* @__PURE__ */ U("<p class=\"warn-text\" role=\"status\"> </p>"), Lm = /* @__PURE__ */ U("<p class=\"muted small-note svelte-bhg3vl\"> </p>"), Rm = /* @__PURE__ */ U("<div class=\"actions\"><button class=\"svelte-bhg3vl\">Open the existing lesson</button></div>"), zm = /* @__PURE__ */ U("<button class=\"svelte-bhg3vl\">Retry same request</button>"), Bm = /* @__PURE__ */ U("<div class=\"actions\"><button class=\"svelte-bhg3vl\">Check outcome</button> <!></div>"), Vm = /* @__PURE__ */ U("<p class=\"notice\">Review the exact text below. It is saved as written, stays on this machine, and is not installed or queued for learning.</p>"), Hm = /* @__PURE__ */ U("<div class=\"field\"><label for=\"curated-quote\">Quote from the session</label> <textarea id=\"curated-quote\" rows=\"3\" class=\"svelte-bhg3vl\"></textarea> <span class=\"hint\"> </span></div> <div class=\"field\"><label for=\"curated-reference\">Reference (optional)</label> <input id=\"curated-reference\" class=\"svelte-bhg3vl\"/> <span class=\"hint\">A quote or a reference is required.</span></div>", 1), Um = /* @__PURE__ */ U("<span class=\"curated__stored svelte-bhg3vl\">Stored wording: <span class=\"lesson-text\"> </span></span>"), Wm = /* @__PURE__ */ U("<div class=\"notice warn\" role=\"status\"> <!> <button class=\"small svelte-bhg3vl\">Edit on top of the current version</button></div>"), Gm = /* @__PURE__ */ U("<button class=\"svelte-bhg3vl\"> </button> <button class=\"danger svelte-bhg3vl\">Purge</button>", 1), Km = /* @__PURE__ */ U("<div class=\"actions\"><button class=\"primary svelte-bhg3vl\">Save</button> <button class=\"svelte-bhg3vl\">Cancel</button> <!></div>"), qm = /* @__PURE__ */ U("<div class=\"notice error\" role=\"alertdialog\" aria-labelledby=\"curated-purge-text\"><p id=\"curated-purge-text\">Purge lesson <span class=\"mono\"> </span> </p> <div class=\"actions\"><button class=\"svelte-bhg3vl\">Keep</button> <button class=\"danger svelte-bhg3vl\">Purge permanently</button></div></div>"), Jm = /* @__PURE__ */ U("<!> <div class=\"field\"><label for=\"curated-text\">Lesson wording</label> <textarea id=\"curated-text\" rows=\"5\" class=\"svelte-bhg3vl\"></textarea></div> <!> <!> <!> <!>", 1), Ym = /* @__PURE__ */ U("<dt>Delivery text</dt> <dd class=\"lesson-text svelte-bhg3vl\"> </dd>", 1), Xm = /* @__PURE__ */ U("<blockquote class=\"lesson-text svelte-bhg3vl\"> </blockquote>"), Zm = /* @__PURE__ */ U("<p class=\"mono\"> </p>"), Qm = /* @__PURE__ */ U("<p class=\"muted\"> </p> <!> <!>", 1), $m = /* @__PURE__ */ U(", repo <span class=\"mono\"> </span>", 1), eh = /* @__PURE__ */ U("Source reflection <span class=\"mono\"> </span>.", 1), th = /* @__PURE__ */ U("<p class=\"muted\"> <span class=\"mono\"> </span><!>.</p> <p class=\"muted\"><!></p>", 1), nh = /* @__PURE__ */ U(", reflection <span class=\"mono\"> </span>", 1), rh = /* @__PURE__ */ U("<p class=\"muted\"> <!>: <span class=\"lesson-text\"> </span></p>"), ih = /* @__PURE__ */ U("<p class=\"warn-text\">The inbox and archive copies disagree. Nothing is changed until you choose.</p> <!>", 1), ah = /* @__PURE__ */ U("<p class=\"warn-text\"> </p>"), oh = /* @__PURE__ */ U("<div class=\"actions\"><button class=\"svelte-bhg3vl\">Accept the current source</button></div>"), sh = /* @__PURE__ */ U("<div class=\"actions\"><button class=\"svelte-bhg3vl\"> </button></div>"), ch = /* @__PURE__ */ U("<span class=\"muted\"> </span>"), lh = /* @__PURE__ */ U("<p class=\"warn-text\">Could not load the history.</p>"), uh = /* @__PURE__ */ U("<p class=\"muted\">Loading history.</p>"), dh = /* @__PURE__ */ U("<p class=\"muted\">No changes yet.</p>"), fh = /* @__PURE__ */ U("<span class=\"lesson-text\"> </span>"), ph = /* @__PURE__ */ U("<li class=\"svelte-bhg3vl\"><span class=\"mono\"> </span> <span class=\"muted\"> </span> <!> <!></li>"), mh = /* @__PURE__ */ U("<div class=\"actions\"><button class=\"svelte-bhg3vl\">Load older changes</button></div>"), hh = /* @__PURE__ */ U("<p class=\"warn-text\">Could not load more history.</p>"), gh = /* @__PURE__ */ U("<ol class=\"curated__history svelte-bhg3vl\"></ol> <!> <!>", 1), _h = /* @__PURE__ */ U("<dl class=\"kv curated__meta svelte-bhg3vl\"><dt>Revision</dt> <dd class=\"svelte-bhg3vl\"> </dd> <dt>Scope</dt> <dd class=\"svelte-bhg3vl\"> </dd> <!></dl> <h5 class=\"svelte-bhg3vl\">Source</h5> <!> <!> <!> <h5 class=\"svelte-bhg3vl\">History<!></h5> <!>", 1), vh = /* @__PURE__ */ U("<section class=\"curated__editor svelte-bhg3vl\" aria-labelledby=\"curated-editor-heading\"><h4 id=\"curated-editor-heading\" class=\"svelte-bhg3vl\"> <span class=\"muted mono\"> </span></h4> <!> <!> <!> <!> <!> <!> <!> <div class=\"actions\"><button class=\"svelte-bhg3vl\">Back to the list</button></div></section>"), yh = /* @__PURE__ */ U("<div class=\"panel curated svelte-bhg3vl\"><div class=\"panel__head svelte-bhg3vl\"><h3 id=\"curated-heading\">Curated lessons</h3> <!></div> <div class=\"panel__body\"><!> <!> <!> <!> <!> <div class=\"curated__controls svelte-bhg3vl\"><div class=\"field svelte-bhg3vl\"><label for=\"curated-project\">Project</label> <select id=\"curated-project\" class=\"svelte-bhg3vl\"><option>Choose a project</option><!></select></div> <div class=\"field svelte-bhg3vl\"><label for=\"curated-search\">Search curated lessons</label> <input id=\"curated-search\" type=\"search\" placeholder=\"Text in the lesson\" class=\"svelte-bhg3vl\"/></div></div> <div class=\"curated__filters svelte-bhg3vl\" role=\"group\" aria-label=\"Show\"><button class=\"svelte-bhg3vl\">Saved</button> <button class=\"svelte-bhg3vl\">Delivery inbox</button> <button class=\"svelte-bhg3vl\">Archived</button> <button class=\"svelte-bhg3vl\">Important</button></div> <!> <div class=\"actions\"><!> <button class=\"svelte-bhg3vl\">Refresh</button> <!></div> <!> <!> <!></div></div>"), bh = {
	hash: "svelte-bhg3vl",
	code: "\n  /* Shared warn and ok tints fall just under 4.5:1 in light: keep the tint, use body text. */.curated.svelte-bhg3vl .notice.warn,\n  .curated.svelte-bhg3vl .chip.ok,\n  .curated.svelte-bhg3vl .chip.warn {color:var(--fg);}.curated.svelte-bhg3vl .panel__head:where(.svelte-bhg3vl) {flex-wrap:wrap;gap:0.4rem;}.curated__installation.svelte-bhg3vl {height:auto;max-width:100%;white-space:normal;overflow-wrap:anywhere;}.curated__controls.svelte-bhg3vl {display:flex;flex-wrap:wrap;gap:0 1rem;}.curated__controls.svelte-bhg3vl .field:where(.svelte-bhg3vl) {flex:1 1 14rem;min-width:0;}.curated__filters.svelte-bhg3vl {display:flex;flex-wrap:wrap;gap:0.4rem;margin-bottom:0.5rem;}.curated__filters.svelte-bhg3vl button:where(.svelte-bhg3vl) {color:var(--fg-soft);}.curated__filters.svelte-bhg3vl button[aria-pressed=\"true\"]:where(.svelte-bhg3vl) {background:var(--accent);border-color:var(--accent);color:var(--accent-ink);}\n  /* Control edges at 3:1 or better in both themes; the shared border token is lighter. */.curated.svelte-bhg3vl textarea:where(.svelte-bhg3vl),\n  .curated.svelte-bhg3vl input:where(.svelte-bhg3vl),\n  .curated.svelte-bhg3vl select:where(.svelte-bhg3vl),\n  .curated.svelte-bhg3vl button:where(.svelte-bhg3vl):not(.primary, .danger, .curated__item) {border-color:var(--muted);}.curated.svelte-bhg3vl button.danger:where(.svelte-bhg3vl) {border-color:var(--err);}.small-note.svelte-bhg3vl {font-size:var(--fs-xs);}.curated__list.svelte-bhg3vl li:where(.svelte-bhg3vl) {padding:0;}.curated__item.svelte-bhg3vl {display:flex;flex-direction:column;align-items:stretch;gap:0.3rem;width:100%;min-height:0;padding:0.5rem 0.6rem;text-align:left;background:transparent;border-color:transparent;box-shadow:none;white-space:normal;}.curated__item[aria-current=\"true\"].svelte-bhg3vl {border-color:var(--accent);}.curated__item.svelte-bhg3vl .row__title:where(.svelte-bhg3vl) {display:flex;flex-wrap:wrap;gap:0.4rem;align-items:center;}.curated__editor.svelte-bhg3vl {margin-top:1rem;padding-top:1rem;border-top:1px solid var(--border);min-width:0;}.curated__editor.svelte-bhg3vl h4:where(.svelte-bhg3vl) {display:flex;flex-wrap:wrap;gap:0.5rem;margin:0 0 0.5rem;overflow-wrap:anywhere;}.curated__editor.svelte-bhg3vl h5:where(.svelte-bhg3vl) {margin:1rem 0 0.4rem;}.curated__editor.svelte-bhg3vl textarea:where(.svelte-bhg3vl),\n  .curated__editor.svelte-bhg3vl input:where(.svelte-bhg3vl) {width:100%;box-sizing:border-box;}.curated__status.svelte-bhg3vl {font-weight:500;}.info-text.svelte-bhg3vl {color:var(--fg-soft);}.curated__stored.svelte-bhg3vl {display:block;margin:0.4rem 0;overflow-wrap:anywhere;}.curated__prompt.svelte-bhg3vl {margin:1rem 0;}.curated__history.svelte-bhg3vl {margin:0;padding-left:1.2rem;}.curated__history.svelte-bhg3vl li:where(.svelte-bhg3vl) {margin-bottom:0.4rem;overflow-wrap:anywhere;}.curated__meta.svelte-bhg3vl dd:where(.svelte-bhg3vl),\n  blockquote.svelte-bhg3vl {overflow-wrap:anywhere;}blockquote.svelte-bhg3vl {margin:0.4rem 0;padding-left:0.8rem;border-left:3px solid var(--border-strong);}"
};
function xh(e, t) {
	We(t, !0), si(e, bh);
	let n = Q.world, r = new sm({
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
	let a = /* @__PURE__ */ P(!1), o = /* @__PURE__ */ P(null), s = /* @__PURE__ */ P(null), c = /* @__PURE__ */ P(null), l = /* @__PURE__ */ M(() => V(i).editor), u = /* @__PURE__ */ M(() => V(i).store?.state === "ready" ? V(i).store.installationId : null), d = /* @__PURE__ */ M(() => V(i).project === null ? null : V(i).choices.find((e) => am(e.scope.project, V(i).project)) ?? null), f = /* @__PURE__ */ M(() => V(l).gate === "ready" ? V(l).loaded : null), p = /* @__PURE__ */ M(() => V(i).extras !== null && V(f) !== null && im(V(i).extras.key, V(f).key) && V(l).gate === "ready"), m = /* @__PURE__ */ M(() => V(l).loaded !== null && V(l).base !== null && V(l).loaded.revision > V(l).base.revision);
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
			text: lm("INSTALLATION_MISMATCH")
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
				text: lm(e.error?.code ?? "CURATION_CONFLICT")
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
				text: lm(e.error.code, e.error.fields)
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
				text: lm(e.error.code, e.error.fields)
			} : e.gate === "ready" ? null : {
				tone: "info",
				text: "Loading the stored copy."
			};
		}
	}
	function ne(e) {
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
	function D(e) {
		let t = e.kind === "explicit_quote" ? "Quote pasted by you. Not checked against a transcript." : "Selected in the console. Not verified against a transcript.";
		return e.quoteRedacted ? `${t} Redacted by you.` : t;
	}
	let re = (e) => e.effectiveText ?? e.originalText ?? "(no text)", ie = /* @__PURE__ */ M(te);
	var ae = yh();
	Cr("keydown", $t, E);
	var oe = I(ae), se = z(I(oe), 2), ce = (e) => {
		var t = um(), n = R(t);
		B(() => G(n, `installation ${V(u) ?? ""}`)), W(e, t);
	}, le = (e) => {
		W(e, dm());
	};
	K(se, (e) => {
		V(u) ? e(ce) : V(i).store?.state === "uninitialized" && e(le, 1);
	}), j(oe);
	var ue = z(oe, 2), de = I(ue), fe = (e) => {
		var t = fm(), n = I(t), a = z(n);
		j(t), B(() => G(n, `${V(i).handshakeError ?? ""} `)), H("click", a, () => void r.handshake()), W(e, t);
	};
	K(de, (e) => {
		V(i).handshakeError && e(fe);
	});
	var pe = z(de, 2), me = (e) => {
		W(e, pm());
	};
	K(pe, (e) => {
		V(i).storageWorks || e(me);
	});
	var he = z(pe, 2), ge = (e) => {
		var t = hm(), a = z(I(t)), o = R(a, !0), s = z(a), c = z(s), l = (e) => {
			var t = mm(), n = R(t);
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
	K(he, (e) => {
		V(i).foreignWorld && e(ge);
	});
	var _e = z(he, 2), ve = (e) => {
		var t = gm(), n = R(t, !0);
		B(() => G(n, V(i).routeError)), W(e, t);
	};
	K(_e, (e) => {
		V(i).routeError && e(ve);
	});
	var ye = z(_e, 2), O = (e) => {
		var t = bm(), n = I(t), a = I(n), o = (e) => {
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
			var t = _m();
			H("click", t, () => void h(() => r.checkOutcome())), W(e, t);
		};
		K(f, (e) => {
			V(i).block.reason === "unknown-origin" && V(l).pending && e(p);
		});
		var m = z(f, 2), g = (e) => {
			var t = vm(), n = R(t);
			B(() => G(n, `Browse installation ${V(i).block.current ?? ""} instead`)), H("click", t, () => r.browseCurrentInstead()), W(e, t);
		};
		K(m, (e) => {
			V(i).block.current !== null && e(g);
		}), j(u);
		var _ = z(u, 2), v = (e) => {
			W(e, ym());
		};
		K(_, (e) => {
			V(i).block.current !== null && e(v);
		}), j(t), H("click", d, () => void r.refresh()), W(e, t);
	};
	K(ye, (e) => {
		V(i).block && e(O);
	});
	var be = z(ye, 2), k = I(be), xe = z(I(k), 2), A = I(xe);
	A.value = A.__value = "", q(z(A), 17, () => V(i).choices, (e) => ho(e.scope.project), (e, t) => {
		var n = xm(), r = R(n), i = {};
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
		W(e, Sm());
	};
	K(je, (e) => {
		V(i).filter === "archived" && e(Me);
	});
	var Ne = z(je, 2), Pe = I(Ne), Fe = (e) => {
		var t = Cm();
		B(() => t.disabled = V(i).project === null || r.binding === null || V(d) !== null && V(d).scope.project.kind === "project" && V(d).root === null), H("click", t, v), W(e, t);
	};
	K(Pe, (e) => {
		na || e(Fe);
	});
	var Ie = z(Pe, 2), Le = z(Ie, 2), Re = (e) => {
		W(e, wm());
	};
	K(Le, (e) => {
		V(i).listLoading && e(Re);
	}), j(Ne);
	var ze = z(Ne, 2), Be = (e) => {}, Ve = (e) => {
		W(e, Tm());
	}, He = (e) => {
		var t = Nm(), n = L(t), a = (e) => {
			var t = Em(), n = R(t);
			B(() => G(n, `Showing the last loaded list. ${V(i).listError ?? ""}`)), W(e, t);
		};
		K(n, (e) => {
			V(i).listError && e(a);
		});
		var o = z(n, 2), s = (e) => {
			var t = Dm(), n = R(t, !0);
			B((e) => G(n, e), [() => T(V(i).listReadAt, V(i).listStale)]), W(e, t);
		};
		K(o, (e) => {
			(V(i).listReadAt !== null || V(i).listStale) && e(s);
		});
		var c = z(o, 2), u = (e) => {
			W(e, Om());
		}, d = (e) => {
			var t = Mm(), n = L(t);
			q(n, 21, () => V(i).items, (e) => `${e.key.kind}:${e.key.id}`, (e, t) => {
				var n = Am(), i = I(n), a = I(i), o = I(a), s = (e) => {
					W(e, km());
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
					() => V(l).target !== null && im(V(l).target.key, V(t).key) ? "true" : void 0,
					() => `chip ${ne(V(t)).tone}`,
					() => ne(V(t)).text,
					() => re(V(t))
				]), H("click", i, () => r.openLesson(V(t))), W(e, n);
			}), j(n);
			var a = z(n, 2), o = (e) => {
				var t = jm();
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
		var t = Pm(), n = I(t), a = I(n), s = (e) => {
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
		var t = vh(), n = I(t), o = I(n), u = R(z(o));
		j(n);
		var d = z(n, 2), g = (e) => {
			var t = Fm(), n = R(t, !0);
			B(() => {
				J(t, 1, `curated__status ${V(ie).tone === "err" ? "error" : V(ie).tone}-text`, "svelte-bhg3vl"), G(n, V(ie).text);
			}), W(e, t);
		};
		K(d, (e) => {
			V(ie) && e(g);
		});
		var _ = z(d, 2), v = (e) => {
			var t = Im(), n = R(t);
			B(() => G(n, `Could not refresh this lesson: ${V(i).detailError ?? ""}`)), W(e, t);
		};
		K(_, (e) => {
			V(i).detailError && e(v);
		});
		var x = z(_, 2), S = (e) => {
			var t = Lm(), n = R(t, !0);
			B((e) => G(n, e), [() => T(V(i).detailReadAt, V(i).detailStale)]), W(e, t);
		};
		K(x, (e) => {
			V(l).mode === "existing" && (V(i).detailReadAt !== null || V(i).detailStale) && e(S);
		});
		var C = z(x, 2), w = (e) => {
			var t = Rm();
			H("click", R(t), () => r.openExisting()), W(e, t);
		};
		K(C, (e) => {
			V(i).captureExists && e(w);
		});
		var E = z(C, 2), te = (e) => {
			var t = Bm(), n = I(t), a = z(n, 2), o = (e) => {
				var t = zm();
				H("click", t, () => void h(() => r.retry())), W(e, t);
			};
			K(a, (e) => {
				V(i).canRetry && !na && e(o);
			}), j(t), H("click", n, () => void h(() => r.checkOutcome())), W(e, t);
		};
		K(E, (e) => {
			V(l).phase === "unknown" && V(l).pending && e(te);
		});
		var ne = z(E, 2), re = (e) => {
			var t = Jm(), n = L(t), o = (e) => {
				W(e, Vm());
			};
			K(n, (e) => {
				V(l).mode === "capture" && e(o);
			});
			var c = z(n, 2), u = z(I(c), 2);
			at(u), Hi(u, (e) => F(s, e), () => V(s)), j(c);
			var d = z(c, 2), p = (e) => {
				var t = Hm(), n = L(t), i = z(I(n), 2);
				at(i);
				var a = R(z(i, 2), !0);
				j(n);
				var o = z(n, 2), s = z(I(o), 2);
				Ai(s), we(2), j(o), B((e) => {
					ji(i, V(l).draft.source.quote ?? ""), i.disabled = V(l).pending !== null, G(a, e), ji(s, V(l).draft.source.reference ?? ""), s.disabled = V(l).pending !== null;
				}, [() => D(V(l).draft.source)]), H("input", i, (e) => r.editSource({ quote: ee(e.currentTarget.value) })), H("input", s, (e) => r.editSource({ reference: ee(e.currentTarget.value) })), W(e, t);
			};
			K(d, (e) => {
				V(l).mode === "capture" && V(l).draft.source && e(p);
			});
			var g = z(d, 2), _ = (e) => {
				var t = Wm(), n = I(t), r = z(n), i = (e) => {
					var t = Um(), n = R(z(I(t)), !0);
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
				var t = Km(), n = I(t), o = z(n, 2), s = z(o, 2), c = (e) => {
					var t = Gm(), n = L(t), i = R(n, !0), o = z(n, 2);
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
				var t = qm(), n = I(t), r = z(I(n)), i = R(r), o = z(r);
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
		K(ne, (e) => {
			V(l).draft && V(l).phase !== "purged" && e(re);
		});
		var ae = z(ne, 2), oe = (e) => {
			var t = _h(), n = L(t), a = z(I(n), 2), o = R(a, !0), s = z(a, 4), c = R(s, !0), u = z(s, 2), d = (e) => {
				var t = Ym(), n = R(z(L(t), 2), !0);
				B(() => G(n, V(f).originalText)), W(e, t);
			};
			K(u, (e) => {
				V(f).originalText !== null && V(f).originalText !== V(f).effectiveText && e(d);
			}), j(n);
			var p = z(n, 4), m = (e) => {
				var t = Qm(), n = L(t), r = R(n, !0), a = z(n, 2), o = (e) => {
					var t = Xm(), n = R(t, !0);
					B(() => G(n, V(i).extras.provenance.source.quote)), W(e, t);
				};
				K(a, (e) => {
					V(i).extras.provenance.source.quote && e(o);
				});
				var s = z(a, 2), c = (e) => {
					var t = Zm(), n = R(t, !0);
					B(() => G(n, V(i).extras.provenance.source.reference)), W(e, t);
				};
				K(s, (e) => {
					V(i).extras.provenance.source.reference && e(c);
				}), B((e) => G(r, e), [() => D(V(i).extras.provenance.source)]), W(e, t);
			}, g = (e) => {
				var t = th(), n = L(t), r = I(n), a = z(r), o = R(a, !0), s = z(a), c = (e) => {
					var t = $m(), n = R(z(L(t)), !0);
					B(() => G(n, V(i).extras.provenance.repo)), W(e, t);
				};
				K(s, (e) => {
					V(i).extras.provenance.repo && e(c);
				}), we(), j(n);
				var l = z(n, 2), u = I(l), d = (e) => {
					var t = eh(), n = R(z(L(t)), !0);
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
				var t = ih();
				q(z(L(t), 2), 17, () => V(i).extras.provenance.copies, Yr, (e, t) => {
					var n = rh(), r = I(n, !0), i = z(r), a = (e) => {
						var n = nh(), r = R(z(L(n)), !0);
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
				var t = ah(), n = R(t);
				B(() => G(n, `The delivery source is ${V(i).extras.provenance.problem === "missing" ? "gone" : "unreadable"}. The saved wording is kept.`)), W(e, t);
			};
			K(p, (e) => {
				V(i).extras.provenance.kind === "capture" ? e(m) : V(i).extras.provenance.kind === "existing_lesson" && V(i).extras.provenance.state === "available" ? e(g, 1) : V(i).extras.provenance.kind === "existing_lesson" && V(i).extras.provenance.state === "conflict" ? e(_, 2) : V(i).extras.provenance.kind === "existing_lesson" && e(v, 3);
			});
			var y = z(p, 2), b = (e) => {
				var t = oh(), n = R(t);
				B(() => n.disabled = V(l).pending !== null), H("click", n, () => void h(() => r.submit({
					kind: "acknowledge-source",
					digest: V(f).sourceDigest
				}))), W(e, t);
			};
			K(y, (e) => {
				!na && V(f).sourceStatus === "changed" && V(f).sourceDigest && e(b);
			});
			var x = z(y, 2), S = (e) => {
				var t = sh(), n = I(t), i = R(n);
				j(t), B(() => G(i, `Open pattern ${V(f).relatedPattern ?? ""} in Review`)), H("click", n, () => r.openReview(V(f).relatedPattern)), W(e, t);
			};
			K(x, (e) => {
				V(f).relatedPattern && e(S);
			});
			var C = z(x, 2), w = z(I(C)), T = (e) => {
				var t = ch(), n = R(t);
				B(() => G(n, `(${V(i).extras.history?.length ?? 0 ?? ""} of ${V(i).extras.historyTotal ?? ""})`)), W(e, t);
			};
			K(w, (e) => {
				V(i).extras.historyTotal !== null && e(T);
			}), j(C);
			var E = z(C, 2), ee = (e) => {
				W(e, lh());
			}, te = (e) => {
				W(e, uh());
			}, ne = (e) => {
				W(e, dh());
			}, re = (e) => {
				var t = gh(), n = L(t);
				q(n, 21, () => V(i).extras.history, (e) => e.revision, (e, t) => {
					var n = ph(), r = I(n), i = R(r), a = z(r), o = z(a), s = R(o, !0), c = z(o, 2), l = (e) => {
						var n = ch(), r = R(n, !0);
						B(() => G(r, V(t).important ? "marked important" : "unmarked")), W(e, n);
					};
					K(c, (e) => {
						V(t).important !== null && e(l);
					});
					var u = z(c, 2), d = (e) => {
						var n = fh(), r = R(n, !0);
						B(() => G(r, V(t).text)), W(e, n);
					};
					K(u, (e) => {
						V(t).text !== null && e(d);
					}), j(n), B(() => {
						G(i, `r${V(t).revision ?? ""}`), G(a, ` ${V(t).kind ?? ""} `), G(s, V(t).at);
					}), W(e, n);
				}), j(n);
				var a = z(n, 2), o = (e) => {
					var t = mh();
					H("click", R(t), () => void r.loadMoreHistory()), W(e, t);
				};
				K(a, (e) => {
					V(i).extras.historyCursor !== null && e(o);
				});
				var s = z(a, 2), c = (e) => {
					W(e, hh());
				};
				K(s, (e) => {
					V(i).extras.historyError && e(c);
				}), W(e, t);
			};
			K(E, (e) => {
				V(i).extras.history === null && V(i).extras.historyError ? e(ee) : V(i).extras.history === null ? e(te, 1) : V(i).extras.history.length === 0 ? e(ne, 2) : e(re, -1);
			}), B((e) => {
				G(o, V(f).revision), G(c, e);
			}, [() => r.scopeLabel(V(f).scope)]), W(e, t);
		};
		K(ae, (e) => {
			V(f) && V(p) && V(i).extras && e(oe);
		});
		var se = R(z(ae, 2));
		j(t), Hi(t, (e) => F(c, e), () => V(c)), B(() => {
			G(o, `${V(l).mode === "capture" ? "New lesson" : "Lesson"} `), G(u, `${V(l).target.key.kind ?? ""}:${V(l).target.key.id ?? ""}`);
		}), H("click", se, () => r.closeEditor()), W(e, t);
	};
	K(qe, (e) => {
		V(l).target && e(Je);
	}), j(ue), j(ae), B((e) => {
		xe.disabled = V(i).choices.length === 0, Se !== (Se = e) && (xe.value = (xe.__value = Se) ?? "", xi(xe, Se)), ji(Te, V(i).search), Te.disabled = V(i).project === null || V(i).block !== null, Y(De, "aria-pressed", V(i).filter === "saved"), De.disabled = V(i).project === null || V(i).block !== null, Y(Oe, "aria-pressed", V(i).filter === "inbox"), Oe.disabled = V(i).project === null || V(i).block !== null, Y(ke, "aria-pressed", V(i).filter === "archived"), ke.disabled = V(i).project === null || V(i).block !== null, Y(Ae, "aria-pressed", V(i).filter === "important"), Ae.disabled = V(i).project === null || V(i).block !== null, Ie.disabled = V(i).project === null && V(i).block === null;
	}, [() => V(i).project === null ? "" : ho(V(i).project)]), H("change", xe, C), H("input", Te, S), H("click", De, () => r.setFilter("saved")), H("click", Oe, () => r.setFilter("inbox")), H("click", ke, () => r.setFilter("archived")), H("click", Ae, () => r.setFilter("important")), H("click", Ie, () => void r.refresh()), W(e, ae), Ge();
}
wr([
	"click",
	"change",
	"input"
]);
//#endregion
//#region src/lib/artifact-actions.ts
var Sh = [
	"promoted",
	"active",
	"live"
];
function Ch(e) {
	return Sh.includes(e.status) && e.origin !== "inline";
}
function wh(e) {
	return Ch(e);
}
function Th(e) {
	return !Ch(e);
}
//#endregion
//#region src/lib/lessons.ts
function Eh(e, t) {
	let n = t.trim().toLowerCase();
	return n === "" ? e : e.filter((e) => e.pattern.toLowerCase().includes(n) || e.text.toLowerCase().includes(n));
}
function Dh(e) {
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
function Oh(e, t) {
	return t !== null && e === t;
}
//#endregion
//#region src/lib/artifact-columns.ts
var kh = [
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
		label: "Activity",
		num: !1
	},
	{
		label: "Feedback",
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
];
//#endregion
//#region src/lib/artifact-pagination.ts
function Ah(e, t, n) {
	if (!Number.isInteger(n) || n < 1) throw RangeError("pageSize must be a positive integer");
	let r = Math.max(0, Math.ceil(e.length / n) - 1), i = Math.min(Math.max(0, Math.trunc(t)), r), a = i * n;
	return {
		items: e.slice(a, a + n),
		page: i,
		start: a,
		total: e.length
	};
}
//#endregion
//#region src/lib/scorecard-display.ts
function jh(e) {
	return e == null ? "unavailable" : String(e);
}
//#endregion
//#region src/lib/operator-requests.ts
function Mh(e) {
	return {
		queued: "Queued",
		running: "In progress",
		done: "Completed",
		stale: "Stale",
		failed: "Failed",
		cancelled: "Cancelled"
	}[e];
}
function Nh(e) {
	return {
		queued: "accent",
		running: "accent",
		done: "ok",
		stale: "warn",
		failed: "err",
		cancelled: "muted"
	}[e];
}
//#endregion
//#region src/lib/external-artifacts.ts
var Ph = /^(?=.{1,200}$)(?!.*\.\.)(skill|hook|rule|agent):[A-Za-z0-9][A-Za-z0-9._-]*(?::[A-Za-z0-9][A-Za-z0-9._-]*)*(?:#[1-9][0-9]{0,3})?$/;
function Fh(e) {
	return Ph.test(e.ref);
}
function Ih(e) {
	return [...new Set(e.map((e) => e.source))].sort();
}
function Lh(e, t, n) {
	let r = t.trim().toLowerCase();
	return e.filter((e) => n && e.source !== n ? !1 : !r || e.name.toLowerCase().includes(r) || e.ref.toLowerCase().includes(r) || e.path.toLowerCase().includes(r));
}
//#endregion
//#region src/panes/Artifacts.svelte
var Rh = (e) => {
	var t = Bh();
	q(t, 21, () => kh, (e) => e.label, (e, t) => {
		var n = zh(), r = R(n, !0);
		B(() => {
			J(n, 1, di(V(t).num ? "num" : void 0), "svelte-13itdk2"), G(r, V(t).label);
		}), W(e, n);
	}), j(t), W(e, t);
}, zh = /* @__PURE__ */ U("<th scope=\"col\"> </th>"), Bh = /* @__PURE__ */ U("<tr></tr>"), Vh = /* @__PURE__ */ U("<dt> </dt> <dd> </dd>", 1), Hh = /* @__PURE__ */ U("<td><details><summary>Activity</summary> <dl class=\"compact-stats\"><dt>Uses, 30 days</dt><dd> </dd> <dt>Recurred, 30 days</dt><dd> </dd> <dt>Rate, baseline</dt><dd> </dd> <dt>Rate, since promotion day (UTC)</dt><dd> </dd> <dt>Rate, since revision</dt><dd> </dd> <dt>Confirmed delivery</dt><dd> </dd> <!></dl></details></td> <td><details><summary>Feedback</summary> <dl class=\"compact-stats\"><dt>Helpful</dt><dd> </dd> <dt>Misfired</dt><dd> </dd> <dt>Human votes</dt><dd> </dd></dl></details></td> <td> </td> <td> </td>", 1), Uh = /* @__PURE__ */ U("<td class=\"muted\">-</td> <td class=\"muted\">-</td> <td class=\"muted\">-</td> <td class=\"muted\">-</td>", 1), Wh = /* @__PURE__ */ U("<td class=\"num\"> </td> <!>", 1), Gh = /* @__PURE__ */ U("<nav class=\"toolbar\"><button class=\"small\">Previous</button> <span> </span> <button class=\"small\">Next</button></nav>"), Kh = /* @__PURE__ */ U("<p class=\"muted\"> <code> </code> lists them all.</p>"), qh = /* @__PURE__ */ U("<!> <span class=\"chip ok\"><strong> </strong> serving</span>", 1), Jh = /* @__PURE__ */ U("<p class=\"muted\"> </p>"), Yh = /* @__PURE__ */ U("<div class=\"empty\"><strong>No active promoted artifacts.</strong> Accept a proposal in Review and it appears here with its scorecard.</div>"), Xh = /* @__PURE__ */ U("<span class=\"mono\"> </span>"), Zh = /* @__PURE__ */ U("<span class=\"muted\">no file yet</span>"), Qh = /* @__PURE__ */ U("<button class=\"small\">Verify</button>"), $h = /* @__PURE__ */ U("<button class=\"small\">Queue refine</button>"), eg = /* @__PURE__ */ U("<button class=\"small danger\">Queue retire</button>"), tg = /* @__PURE__ */ U("<button class=\"small danger\">Delete</button>"), ng = /* @__PURE__ */ U("<tr><td class=\"mono\"> </td><td> </td><td><!></td><td><span> </span></td><!><td><div class=\"row-actions svelte-13itdk2\"><button class=\"small\">Preview</button> <!> <!> <!> <!></div></td></tr>"), rg = /* @__PURE__ */ U("<div class=\"table-wrap\"><table><thead><!></thead><tbody></tbody></table></div>"), ig = /* @__PURE__ */ U("<span class=\"chip warn\">truncated: the list stopped at its cap</span>"), ag = /* @__PURE__ */ U("<span class=\"chip\"><strong> </strong> found</span> <!>", 1), og = /* @__PURE__ */ U("<div class=\"notice error\"> </div>"), sg = /* @__PURE__ */ U("<div class=\"empty\"><strong>Nothing else found.</strong> No skills, agents, hooks or rules files outside the ledger.</div>"), cg = /* @__PURE__ */ U("<option> </option>"), lg = /* @__PURE__ */ U("<p class=\"muted\">No row matches the filter.</p>"), ug = /* @__PURE__ */ U("<button class=\"small\">Good</button> <button class=\"small\">Bad</button>", 1), dg = /* @__PURE__ */ U("<tr><td class=\"mono\"> </td><td> </td><td><span class=\"mono\"> </span> <span class=\"muted\"> </span></td><td><span> </span></td><!><td><div class=\"row-actions svelte-13itdk2\"><button class=\"small\">Preview</button> <!></div></td></tr>"), fg = /* @__PURE__ */ U("<div class=\"toolbar\"><div class=\"field\"><label for=\"external-filter\">Filter</label> <input id=\"external-filter\" type=\"search\" placeholder=\"Name, ref or path\"/></div> <div class=\"field\"><label for=\"external-source\">Source</label> <select id=\"external-source\"><option>All sources</option><!></select></div></div> <!> <!>", 1), pg = /* @__PURE__ */ U("<div class=\"empty\"><strong>Nothing waiting.</strong> A lesson is queued here when a pattern has advice for you, and it clears once your next session picks it up.</div>"), mg = /* @__PURE__ */ U("<li><div class=\"row__title\"><span class=\"mono\"> </span> <span class=\"muted\"> </span></div> <p class=\"lesson-text lesson-text--clamped\"> </p></li>"), hg = /* @__PURE__ */ U("<div class=\"actions lessons-actions\"><button> </button></div>"), gg = /* @__PURE__ */ U("<ul class=\"list\"></ul> <!>", 1), _g = /* @__PURE__ */ U("<!> <div class=\"field lessons-search\"><label for=\"lesson-search\">Search lessons</label> <input id=\"lesson-search\" type=\"search\" placeholder=\"Pattern or lesson text\"/></div> <!>", 1), vg = /* @__PURE__ */ U("<p class=\"muted\">No operator requests yet.</p>"), yg = /* @__PURE__ */ U("<a href=\"#/review\">Open staged proposal</a>"), bg = /* @__PURE__ */ U("<span>Already merged: <code> </code></span>"), xg = /* @__PURE__ */ U("<span class=\"notice error\"> </span>"), Sg = /* @__PURE__ */ U("<button class=\"small\">Cancel request</button>"), Cg = /* @__PURE__ */ U("<li><div class=\"row__title\"><span class=\"mono grow\"> </span> <span> </span></div> <div class=\"meta\"><span> </span> <span> </span> <!> <!> <!></div></li>"), wg = /* @__PURE__ */ U("<ul class=\"list\" aria-label=\"Operator requests\"></ul>"), Tg = /* @__PURE__ */ U("<p class=\"lesson-text\"> </p>"), Eg = /* @__PURE__ */ U("<li><div class=\"row__title\"><span class=\"mono\"> </span> <span class=\"muted\"> </span></div> <!></li>"), Dg = /* @__PURE__ */ U("<ul class=\"list\"></ul>"), Og = /* @__PURE__ */ U("<!> <div class=\"field lessons-search\"><label for=\"all-lesson-search\">Search lessons</label> <input id=\"all-lesson-search\" type=\"search\" placeholder=\"Pattern or lesson text\"/></div> <!>", 1), kg = /* @__PURE__ */ U("<p class=\"muted\">Loading the live artifact.</p>"), Ag = /* @__PURE__ */ U("<div class=\"notice warn\">Uncommitted local changes: this is what is served right now, but it was never accepted in review.</div>"), jg = /* @__PURE__ */ U("<div class=\"preview-meta svelte-13itdk2\"><span class=\"chip\"> </span> <span class=\"badge mono\"> </span> <span> </span></div> <!> <pre class=\"file svelte-13itdk2\"> </pre>", 1), Mg = /* @__PURE__ */ U("<p class=\"muted\">Loading the file.</p>"), Ng = /* @__PURE__ */ U("<span class=\"chip warn\">cut at 256 KB</span>"), Pg = /* @__PURE__ */ U("<div class=\"preview-meta svelte-13itdk2\"><span class=\"chip\"> </span> <span class=\"badge mono\"> </span> <!></div> <pre class=\"file svelte-13itdk2\"> </pre>", 1), Fg = /* @__PURE__ */ U("<span class=\"muted\">Saving request...</span>"), Ig = /* @__PURE__ */ U("<button>Cancel</button> <button class=\"primary\">Queue request</button>", 1), Lg = /* @__PURE__ */ U("<p class=\"muted\">Queue a version-bound request for <strong class=\"mono\"> </strong>. The worker stages a proposal; it does not change the live artifact. Review the result before accepting it.</p> <div class=\"field\"><label for=\"refine-instruction\">Instruction, optional</label> <textarea id=\"refine-instruction\" placeholder=\"Describe what should change. Leave blank to let the drafter redraft on its own judgment.\"></textarea> <span class=\"hint\"> </span></div> <div class=\"toolbar\"><!></div>", 1), Rg = /* @__PURE__ */ U("<p class=\"muted\">Running the offline checks and the router probe.</p>"), zg = /* @__PURE__ */ U("<li class=\"svelte-13itdk2\"><span> </span> <span> </span></li>"), Bg = /* @__PURE__ */ U("<div class=\"toolbar\"><button class=\"primary\"> </button></div>"), Vg = /* @__PURE__ */ U("<p>Currently <strong> </strong>; the router would pick <strong> </strong>.</p> <p class=\"muted\"> </p> <!>", 1), Hg = /* @__PURE__ */ U("<ul class=\"check-list svelte-13itdk2\"><li class=\"svelte-13itdk2\"><span> </span> <span>Artifact exists</span></li> <li class=\"svelte-13itdk2\"><span> </span> <span> </span></li> <li class=\"svelte-13itdk2\"><span> </span> <span> </span></li> <!></ul> <div class=\"panel__head\"><h3>Router verdict</h3></div> <!>", 1), Ug = /* @__PURE__ */ U("<div class=\"toolbar\"><button>Refresh</button> <button>Rebuild scorecards</button></div> <div class=\"panel\"><div class=\"panel__head\"><h3>Promoted artifacts</h3> <!></div> <div class=\"panel__body\"><!></div></div> <div class=\"panel\"><div class=\"panel__head\"><h3>Already on this host</h3> <!></div> <div class=\"panel__body\"><p class=\"muted\">Skills, agents, hooks and rules files the host already loads that sil did not promote. sil does not own them, so there is no refine, retire or delete here.</p> <!></div></div> <div class=\"panel\"><div class=\"panel__head\"><h3>Lessons waiting for delivery</h3> <span class=\"chip\"><strong> </strong> queued</span></div> <div class=\"panel__body lessons-card__body\"><!></div></div> <div class=\"panel\"><div class=\"panel__head\"><h3>Operator requests</h3> <button class=\"small\">Refresh status</button></div> <div class=\"panel__body\"><!></div></div> <!> <!> <!> <!> <!> <!> <div class=\"panel\"><div class=\"panel__head\"><h3>Record your own verdict</h3> <span class=\"spacer\"></span> <span class=\"muted\"> </span></div> <div class=\"panel__body\"><div class=\"field\"><label for=\"feedback-ref\">Artifact reference</label> <input id=\"feedback-ref\"/> <span class=\"hint\">for example skill:verify-callsites</span></div> <div class=\"field verdict svelte-13itdk2\"><label for=\"feedback-vote\">Verdict</label> <select id=\"feedback-vote\"><option>Good, it helped</option><option>Bad, it misfired</option></select></div> <div class=\"field\"><label for=\"feedback-note\">Note, optional</label> <input id=\"feedback-note\"/> <span class=\"hint\">What happened, in one line. Stored with the vote.</span></div> <div class=\"toolbar\"><button class=\"primary\">Record feedback</button></div></div></div>", 1), Wg = {
	hash: "svelte-13itdk2",
	code: ".verdict.svelte-13itdk2 {max-width:16rem;}.row-actions.svelte-13itdk2 {display:flex;flex-wrap:nowrap;white-space:nowrap;gap:0.4rem;}.preview-meta.svelte-13itdk2 {display:flex;align-items:center;gap:0.5rem;margin-bottom:0.75rem;}.file.svelte-13itdk2 {max-height:26rem;margin:0;overflow:auto;padding:0.75rem 0.85rem;border:1px solid var(--border);border-radius:var(--r-md);background:var(--panel);font-family:var(--font-mono);font-size:var(--fs-sm);line-height:1.55;white-space:pre-wrap;overflow-wrap:anywhere;}.check-list.svelte-13itdk2 {display:flex;flex-direction:column;gap:0.5rem;margin:0 0 1rem;padding:0;list-style:none;}.check-list.svelte-13itdk2 li:where(.svelte-13itdk2) {display:flex;align-items:baseline;gap:0.5rem;}"
};
function Gg(e, t) {
	We(t, !0), si(e, Wg);
	let n = (e, t = d, n = d, r = d) => {
		var i = Wh(), a = L(i), o = R(a, !0), s = z(a, 2), c = (e) => {
			var t = Hh(), i = L(t), a = I(i), o = z(I(a), 2), s = z(I(o)), c = R(s, !0), l = z(s, 3), u = R(l, !0), d = z(l, 3), f = R(d, !0), p = z(d, 3), m = R(p, !0), h = z(p, 3), g = R(h, !0), _ = z(h, 3), v = R(_, !0), y = z(_, 2), b = (e) => {
				var t = Vh(), r = L(t), i = R(r), a = R(z(r, 2), !0);
				B((e) => {
					G(i, `Split recurrence since ${n().split_recurrence.parent ?? ""}`), G(a, e);
				}, [() => ie(n().split_recurrence)]), W(e, t);
			};
			K(y, (e) => {
				n().split_recurrence && e(b);
			}), j(o), j(a), j(i);
			var x = z(i, 2), S = I(x), C = z(I(S), 2), w = z(I(C)), T = R(w, !0), E = z(w, 3), ee = R(E, !0), te = R(z(E, 3), !0);
			j(C), j(S), j(x);
			var ne = z(x, 2), D = R(ne, !0), ae = R(z(ne, 2), !0);
			B((e, t, r, i, a, o) => {
				G(c, n().uses_30d), G(u, e), G(f, t), G(m, r), G(g, i), G(v, a), G(T, n().helpful), G(ee, n().misfired), G(te, o), G(D, n().proposal), G(ae, n().reason);
			}, [
				() => jh(n().recurrence_30d),
				() => ie(n().rate_baseline),
				() => ie(n().rate_since_promotion),
				() => ie(n().rate_since_revision),
				() => jh(r()?.sessions),
				() => re(n())
			]), W(e, t);
		}, l = (e) => {
			var t = Uh();
			we(6), W(e, t);
		};
		K(s, (e) => {
			n() ? e(c) : e(l, -1);
		}), B(() => G(o, t())), W(e, i);
	}, r = (e, t = d, n = d, r = d, i = d) => {
		var a = Fr(), o = L(a), s = (e) => {
			var a = Gh(), o = I(a), s = z(o, 2), c = R(s), l = z(s, 2);
			j(a), B((e) => {
				Y(a, "aria-label", t()), o.disabled = n() === 0, G(c, `${n() + 1} to ${e ?? ""} of ${r() ?? ""}`), l.disabled = n() + b >= r();
			}, [() => Math.min(n() + b, r())]), H("click", o, () => i()(n() / b - 1)), H("click", l, () => i()(n() / b + 1)), W(e, a);
		};
		K(o, (e) => {
			r() > b && e(s);
		}), W(e, a);
	}, i = (e) => {
		var t = Fr(), n = L(t), r = (e) => {
			var t = Kh(), n = I(t), r = R(z(n));
			we(), j(t), B((e) => {
				G(n, `Showing the newest ${V(l).length ?? ""}. ${e ?? ""} left out to fit the console's reply limit; `), G(r, `sil lessons --world ${V(p) ?? ""}`);
			}, [() => tc(V(f), "older lesson")]), W(e, t);
		};
		K(n, (e) => {
			V(f) > 0 && e(r);
		}), W(e, t);
	}, a = /* @__PURE__ */ P(Xt([])), o = /* @__PURE__ */ P(Xt([])), s = /* @__PURE__ */ P(null), c = /* @__PURE__ */ P(Xt(/* @__PURE__ */ new Set())), l = /* @__PURE__ */ P(Xt([])), u = /* @__PURE__ */ P(0), f = /* @__PURE__ */ P(0), p = /* @__PURE__ */ P(""), m = /* @__PURE__ */ P(!1), h = /* @__PURE__ */ P(""), g = /* @__PURE__ */ P(""), _ = /* @__PURE__ */ P("good"), v = /* @__PURE__ */ P(""), y = /* @__PURE__ */ P(!1), b = 5, x = /* @__PURE__ */ P(0), S = /* @__PURE__ */ P(0), C = /* @__PURE__ */ M(() => V(a).filter((e) => Sh.includes(e.status))), w = /* @__PURE__ */ M(() => V(C).length), T = /* @__PURE__ */ M(() => Ah(V(C), V(x), 5)), E = /* @__PURE__ */ M(() => V(T).start), ee = /* @__PURE__ */ M(() => Eh(V(l), V(v))), te = /* @__PURE__ */ M(() => Dh(V(ee))), ne = /* @__PURE__ */ M(() => V(te).slice(0, 8));
	function D(e) {
		return Sh.includes(e) ? "chip ok" : e === "staged" ? "chip accent" : "chip";
	}
	function re(e) {
		return `${e.human_good} good, ${e.human_bad} bad`;
	}
	function ie(e) {
		return e ? e.rate === null ? `n/a (${e.sessions} sessions)` : `${e.hits}/${e.sessions} (${Math.round(e.rate * 100)}%)` : "n/a (0 sessions)";
	}
	async function ae() {
		try {
			F(a, await Z("router.inventory", { world: Q.world }), !0);
		} catch (e) {
			$(`Could not load the inventory: ${e.message}`);
			return;
		} finally {
			F(m, !0);
		}
		try {
			let e = await Z("lessons.inbox", { world: Q.world });
			F(l, e.lessons, !0), F(u, e.total, !0), F(f, e.omitted, !0), F(p, Q.world, !0);
		} catch (e) {
			$(`Could not load lessons: ${e.message}`);
		}
		await oe();
	}
	async function oe() {
		F(s, null);
		try {
			let e = await Z("requests.list", { world: Q.world });
			F(o, e.requests, !0);
		} catch (e) {
			F(s, e.message, !0);
		}
	}
	async function se(e, t, n) {
		if (!e.live_state) {
			$(`${e.pattern}: the live revision is unavailable; refresh before submitting.`);
			return;
		}
		let r = new Set(V(c)).add(e.pattern);
		F(c, r, !0);
		try {
			let r = await Z(`requests.${t}`, {
				world: Q.world,
				request_id: $o(),
				pattern: e.pattern,
				live_state: e.live_state,
				...t === "retire" ? { confirm: !0 } : {},
				...n ? { instruction: n } : {}
			});
			F(o, [r.request, ...V(o).filter((e) => e.id !== r.request.id)], !0), $(`${e.pattern}: request ${Mh(r.request.state).toLowerCase()}.`, "ok"), await oe();
		} catch (n) {
			$(`Could not queue ${t} for ${e.pattern}: ${n.message}`);
		} finally {
			let t = new Set(V(c));
			t.delete(e.pattern), F(c, t, !0);
		}
	}
	async function ce(e) {
		try {
			let t = await Z("requests.cancel", {
				world: Q.world,
				request_id: e.id
			});
			F(o, V(o).map((n) => n.id === e.id ? t.request : n), !0);
		} catch (t) {
			$(`Could not cancel request for ${e.pattern}: ${t.message}`);
		}
	}
	let le = /* @__PURE__ */ M(() => [...V(o)].reverse().slice(0, 10));
	async function ue() {
		try {
			$(`Scorecards rebuilt: ${(await Z("artifacts.rebuild", { world: Q.world })).path}`, "ok"), await ae();
		} catch (e) {
			$(`Could not rebuild the scorecards: ${e.message}`);
		}
	}
	async function de(e) {
		window.confirm(`Queue retirement of ${e.pattern}? The artifact stays live until a proposal is reviewed and accepted.`) && await se(e, "retire");
	}
	async function fe(e, t) {
		let n = t ? " The file it points at stays where it is." : "";
		if (window.confirm(`Delete ${e}? It disappears from this list and any staged branch is discarded.${n}`)) try {
			let t = await Z("router.delete", {
				world: Q.world,
				pattern: e,
				confirm: !0
			});
			$(t.kept ? `${e} deleted. ${t.kept} was left in place.` : `${e} deleted.`, "ok"), await ae();
		} catch (t) {
			$(`Could not delete ${e}: ${t.message}`);
		}
	}
	let pe = /* @__PURE__ */ P(!1), me = /* @__PURE__ */ P(!1), he = /* @__PURE__ */ P(null), ge = /* @__PURE__ */ P(null);
	async function _e(e) {
		F(pe, !0), F(me, !0), F(he, null), F(ge, null);
		try {
			F(he, await Z("artifacts.preview", {
				world: Q.world,
				pattern: e
			}), !0);
		} catch (e) {
			F(ge, e.message, !0);
		} finally {
			F(me, !1);
		}
	}
	let ve = /* @__PURE__ */ P(!1), ye = /* @__PURE__ */ P(!1), O = /* @__PURE__ */ P(null), be = /* @__PURE__ */ P(null), k = /* @__PURE__ */ P(null);
	async function xe(e) {
		F(ve, !0), F(ye, !0), F(O, null), F(be, null), F(k, e, !0);
		try {
			let t = await Z("artifacts.verify", {
				world: Q.world,
				pattern: e
			});
			if (!Oh(e, V(k))) return;
			F(O, t, !0), F(ye, !1);
		} catch (t) {
			if (!Oh(e, V(k))) return;
			F(be, t.message, !0), F(ye, !1);
		}
	}
	let A = /* @__PURE__ */ P(!1), Se = /* @__PURE__ */ P(null), Ce = /* @__PURE__ */ P("");
	function Te(e) {
		F(Se, e, !0), F(Ce, ""), F(A, !0);
	}
	function Ee() {
		F(A, !1), F(Se, null);
	}
	async function De() {
		V(Se) && (await se(V(Se), "refine", V(Ce).trim() || void 0), F(A, !1), F(Se, null));
	}
	let Oe = /* @__PURE__ */ M(() => {
		let e = V(O)?.type_check;
		return e && "upgrade" in e && e.upgrade ? e.router_type : null;
	});
	async function ke() {
		let e = V(O)?.pattern ?? null, t = V(Oe);
		if (e && t && window.confirm(`Re-home ${e} to ${t}? The move is staged for review, not applied yet.`)) try {
			await Z("router.rehome", {
				world: Q.world,
				pattern: e,
				artifact_type: t,
				confirm: t === "none"
			}), $(`${e}: re-home to ${t} staged. Accept it in Review to apply the move.`, "ok"), F(ve, !1), await ae();
		} catch (t) {
			$(`Could not re-home ${e}: ${t.message}`);
		}
	}
	async function Ae() {
		try {
			await Z("feedback.add", {
				world: Q.world,
				ref: V(h).trim(),
				vote: V(_),
				note: V(g)
			}), $("Feedback recorded", "ok"), F(h, ""), F(g, ""), await ae();
		} catch (e) {
			$(`Could not record feedback: ${e.message}`);
		}
	}
	let je = /* @__PURE__ */ P(Xt([])), Me = /* @__PURE__ */ P(!1), Ne = /* @__PURE__ */ P(!1), Pe = /* @__PURE__ */ P(null), Fe = /* @__PURE__ */ P(""), Ie = /* @__PURE__ */ P(""), Le = /* @__PURE__ */ M(() => Ih(V(je))), Re = /* @__PURE__ */ M(() => Lh(V(je), V(Fe), V(Ie))), ze = /* @__PURE__ */ M(() => Ah(V(Re), V(S), 5)), Be = /* @__PURE__ */ M(() => V(ze).start);
	async function Ve() {
		F(Pe, null);
		try {
			let e = await Z("artifacts.external", { world: Q.world });
			F(je, e.rows, !0), F(Me, e.truncated, !0);
		} catch (e) {
			F(je, [], !0), F(Me, !1), F(Pe, e.message, !0);
		} finally {
			F(Ne, !0);
		}
	}
	let He = /* @__PURE__ */ P(!1), Ue = /* @__PURE__ */ P(!1), Ke = /* @__PURE__ */ P(null), qe = /* @__PURE__ */ P(null);
	async function Je(e) {
		F(He, !0), F(Ue, !0), F(Ke, null), F(qe, null);
		try {
			F(Ke, await Z("artifacts.externalPreview", {
				world: Q.world,
				ref: e
			}), !0);
		} catch (e) {
			F(qe, e.message, !0);
		} finally {
			F(Ue, !1);
		}
	}
	async function Ye(e, t) {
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
	function Xe() {
		ae(), Ve();
	}
	Ui(Xe);
	var Ze = Ug(), Qe = L(Ze), $e = I(Qe), et = z($e, 2);
	j(Qe);
	var tt = z(Qe, 2), nt = I(tt), rt = z(I(nt), 2), it = (e) => {
		var t = qh(), n = L(t);
		r(n, () => "Promoted artifacts pages", () => V(E), () => V(w), () => (e) => F(x, e, !0));
		var i = z(n, 2), a = R(I(i), !0);
		we(), j(i), B(() => G(a, V(w))), W(e, t);
	};
	K(rt, (e) => {
		V(m) && e(it);
	}), j(nt);
	var ot = z(nt, 2), st = I(ot), ct = (e) => {
		var t = Jh(), n = R(t);
		B(() => G(n, `Loading the inventory for ${Q.world ?? ""}.`)), W(e, t);
	}, lt = (e) => {
		W(e, Yh());
	}, ut = (e) => {
		var t = rg(), r = I(t), i = I(r);
		Rh(I(i)), j(i);
		var a = z(i);
		q(a, 21, () => V(T).items, (e) => e.pattern, (e, t) => {
			var r = ng(), i = I(r), a = R(i, !0), o = z(i), s = R(o, !0), l = z(o), u = I(l), d = (e) => {
				var n = Xh(), r = R(n, !0);
				B(() => G(r, V(t).served_by)), W(e, n);
			}, f = (e) => {
				W(e, Zh());
			};
			K(u, (e) => {
				V(t).served_by ? e(d) : e(f, -1);
			}), j(l);
			var p = z(l), m = I(p), h = R(m, !0);
			j(p);
			var g = z(p);
			n(g, () => V(t).reflections, () => V(t).scorecard, () => V(t).scorecard?.confirmed_delivery_since_revision);
			var _ = z(g), v = I(_), y = I(v), b = z(y, 2), x = (e) => {
				var n = Qh();
				H("click", n, () => xe(V(t).pattern)), W(e, n);
			}, S = /* @__PURE__ */ M(() => Sh.includes(V(t).status));
			K(b, (e) => {
				V(S) && e(x);
			});
			var C = z(b, 2), w = (e) => {
				var n = $h();
				B((e) => n.disabled = e, [() => V(c).has(V(t).pattern)]), H("click", n, () => Te(V(t))), W(e, n);
			}, T = /* @__PURE__ */ M(() => wh(V(t)));
			K(C, (e) => {
				V(T) && e(w);
			});
			var E = z(C, 2), ee = (e) => {
				var n = eg();
				B((e) => n.disabled = e, [() => V(c).has(V(t).pattern)]), H("click", n, () => de(V(t))), W(e, n);
			}, te = /* @__PURE__ */ M(() => Ch(V(t)));
			K(E, (e) => {
				V(te) && e(ee);
			});
			var ne = z(E, 2), re = (e) => {
				var n = tg();
				H("click", n, () => fe(V(t).pattern, V(t).origin === "inline")), W(e, n);
			}, ie = /* @__PURE__ */ M(() => Th(V(t)));
			K(ne, (e) => {
				V(ie) && e(re);
			}), j(v), j(_), j(r), B((e) => {
				G(a, V(t).pattern), G(s, V(t).artifact_type), J(m, 1, e, "svelte-13itdk2"), G(h, V(t).status);
			}, [() => di(D(V(t).status))]), H("click", y, () => _e(V(t).pattern)), W(e, r);
		}), j(a), j(r), j(t), W(e, t);
	};
	K(st, (e) => {
		V(m) ? V(w) === 0 ? e(lt, 1) : e(ut, -1) : e(ct);
	}), j(ot), j(tt);
	var dt = z(tt, 2), ft = I(dt), pt = z(I(ft), 2), mt = (e) => {
		var t = ag(), n = L(t), r = R(I(n), !0);
		we(), j(n);
		var i = z(n, 2), a = (e) => {
			W(e, ig());
		};
		K(i, (e) => {
			V(Me) && e(a);
		}), B(() => G(r, V(je).length)), W(e, t);
	};
	K(pt, (e) => {
		V(Ne) && !V(Pe) && e(mt);
	}), j(ft);
	var ht = z(ft, 2), gt = z(I(ht), 2), _t = (e) => {
		var t = Jh(), n = R(t);
		B(() => G(n, `Scanning the host for ${Q.world ?? ""}.`)), W(e, t);
	}, vt = (e) => {
		var t = og(), n = R(t);
		B(() => G(n, `Could not list what is on this host: ${V(Pe) ?? ""}`)), W(e, t);
	}, yt = (e) => {
		W(e, sg());
	}, bt = (e) => {
		var t = fg(), i = L(t), a = I(i), o = z(I(a), 2);
		Ai(o), j(a);
		var s = z(a, 2), c = z(I(s), 2), l = I(c);
		l.value = l.__value = "", q(z(l), 16, () => V(Le), (e) => e, (e, t) => {
			var n = cg(), r = R(n, !0), i = {};
			B(() => {
				G(r, t), i !== (i = t) && (n.value = (n.__value = i) ?? "");
			}), W(e, n);
		}), j(c), Si(c), j(s), j(i);
		var u = z(i, 2);
		r(u, () => "Host artifacts pages", () => V(Be), () => V(Re).length, () => (e) => F(S, e, !0));
		var d = z(u, 2), f = (e) => {
			W(e, lg());
		}, p = (e) => {
			var t = rg(), r = I(t), i = I(r);
			Rh(I(i)), j(i);
			var a = z(i);
			q(a, 21, () => V(ze).items, (e) => e.ref, (e, t) => {
				var r = dg(), i = I(r), a = R(i, !0), o = z(i), s = R(o, !0), c = z(o), l = I(c), u = R(l, !0), d = R(z(l, 2));
				j(c);
				var f = z(c), p = I(f), m = R(p, !0);
				j(f);
				var h = z(f);
				n(h, () => V(t).reflections, () => V(t).scorecard);
				var g = z(h), _ = I(g), v = I(_), y = z(v, 2), b = (e) => {
					var n = ug(), r = L(n), i = z(r, 2);
					H("click", r, () => Ye(V(t).ref, "good")), H("click", i, () => Ye(V(t).ref, "bad")), W(e, n);
				}, x = /* @__PURE__ */ M(() => Fh(V(t)));
				K(y, (e) => {
					V(x) && e(b);
				}), j(_), j(g), j(r), B((e) => {
					G(a, V(t).name), G(s, V(t).artifact_type), G(u, V(t).served_by), G(d, `from ${V(t).source ?? ""}`), J(p, 1, e, "svelte-13itdk2"), Y(p, "title", `Not in the ledger; found in ${V(t).source}`), G(m, V(t).status);
				}, [() => di(D(V(t).status))]), H("click", v, () => Je(V(t).ref)), W(e, r);
			}), j(a), j(r), j(t), W(e, t);
		};
		K(d, (e) => {
			V(Re).length === 0 ? e(f) : e(p, -1);
		}), H("input", o, () => F(S, 0)), Fi(o, () => V(Fe), (e) => F(Fe, e)), H("change", c, () => F(S, 0)), Ci(c, () => V(Ie), (e) => F(Ie, e)), W(e, t);
	};
	K(gt, (e) => {
		V(Ne) ? V(Pe) ? e(vt, 1) : V(je).length === 0 ? e(yt, 2) : e(bt, -1) : e(_t);
	}), j(ht), j(dt);
	var xt = z(dt, 2), St = I(xt), Ct = z(I(St), 2), N = R(I(Ct), !0);
	we(), j(Ct), j(St);
	var wt = z(St, 2), Tt = I(wt), Et = (e) => {
		W(e, pg());
	}, Dt = (e) => {
		var t = Kh(), n = I(t), r = R(z(n));
		we(), j(t), B((e) => {
			G(n, `No lesson fits the console's reply limit; ${e ?? ""} queued. `), G(r, `sil lessons --world ${V(p) ?? ""}`);
		}, [() => tc(V(u), "lesson")]), W(e, t);
	}, Ot = (e) => {
		var t = _g(), n = L(t);
		i(n);
		var r = z(n, 2), a = z(I(r), 2);
		Ai(a), j(r);
		var o = z(r, 2), s = (e) => {
			var t = Jh(), n = R(t);
			B((e) => G(n, `No lesson matches "${e ?? ""}".`), [() => V(v).trim()]), W(e, t);
		}, c = (e) => {
			var t = gg(), n = L(t);
			q(n, 21, () => V(ne), (e) => e.pattern, (e, t) => {
				var n = mg(), r = I(n), i = I(r), a = R(i, !0), o = R(z(i, 2));
				j(r);
				var s = R(z(r, 2), !0);
				j(n), B((e) => {
					G(a, V(t).pattern), G(o, `· ${e ?? ""}`), G(s, V(t).items[0].text);
				}, [() => tc(V(t).items.length, "lesson")]), W(e, n);
			}), j(n);
			var r = z(n, 2), i = (e) => {
				var t = hg(), n = I(t), r = R(n);
				j(t), B(() => G(r, `Show all ${V(te).length ?? ""}`)), H("click", n, () => F(y, !0)), W(e, t);
			};
			K(r, (e) => {
				V(te).length > V(ne).length && e(i);
			}), W(e, t);
		};
		K(o, (e) => {
			V(te).length === 0 ? e(s) : e(c, -1);
		}), Fi(a, () => V(v), (e) => F(v, e)), W(e, t);
	};
	K(Tt, (e) => {
		V(u) === 0 ? e(Et) : V(l).length === 0 ? e(Dt, 1) : e(Ot, -1);
	}), j(wt), j(xt);
	var kt = z(xt, 2), At = I(kt), jt = z(I(At), 2);
	j(At);
	var Mt = z(At, 2), Nt = I(Mt), Pt = (e) => {
		var t = og(), n = R(t);
		B(() => G(n, `Could not load operator requests: ${V(s) ?? ""}`)), W(e, t);
	}, Ft = (e) => {
		W(e, vg());
	}, It = (e) => {
		var t = wg();
		q(t, 21, () => V(le), (e) => e.id, (e, t) => {
			var n = Cg(), r = I(n), i = I(r), a = R(i, !0), o = z(i, 2), s = R(o, !0);
			j(r);
			var c = z(r, 2), l = I(c), u = R(l, !0), d = z(l, 2), f = R(d, !0), p = z(d, 2), m = (e) => {
				var n = yg();
				H("click", n, () => Q.openReviewPattern = V(t).result.pattern), W(e, n);
			}, h = (e) => {
				var n = bg(), r = R(z(I(n)), !0);
				j(n), B((e) => G(r, e), [() => V(t).result.commit.slice(0, 12)]), W(e, n);
			};
			K(p, (e) => {
				V(t).result?.disposition === "staged" ? e(m) : V(t).result?.disposition === "merged" && e(h, 1);
			});
			var g = z(p, 2), _ = (e) => {
				var n = xg(), r = R(n, !0);
				B(() => G(r, V(t).error)), W(e, n);
			};
			K(g, (e) => {
				V(t).error && e(_);
			});
			var v = z(g, 2), y = (e) => {
				var n = Sg();
				H("click", n, () => ce(V(t))), W(e, n);
			};
			K(v, (e) => {
				V(t).state === "queued" && e(y);
			}), j(c), j(n), B((e, n, r) => {
				G(a, V(t).pattern), J(o, 1, `chip ${e ?? ""}`, "svelte-13itdk2"), G(s, n), G(u, V(t).kind === "refine" ? "Refinement" : "Retirement"), G(f, r);
			}, [
				() => Nh(V(t).state),
				() => Mh(V(t).state),
				() => new Date(V(t).updated_at).toLocaleString()
			]), W(e, n);
		}), j(t), W(e, t);
	};
	K(Nt, (e) => {
		V(s) ? e(Pt) : V(le).length === 0 ? e(Ft, 1) : e(It, -1);
	}), j(Mt), j(kt);
	var Lt = z(kt, 2);
	xh(Lt, {});
	var Rt = z(Lt, 2);
	Sl(Rt, {
		title: "Lessons waiting for delivery",
		get open() {
			return V(y);
		},
		set open(e) {
			F(y, e, !0);
		},
		children: (e, t) => {
			var n = Og(), r = L(n);
			i(r);
			var a = z(r, 2), o = z(I(a), 2);
			Ai(o), j(a);
			var s = z(a, 2), c = (e) => {
				var t = Jh(), n = R(t);
				B((e) => G(n, `No lesson matches "${e ?? ""}".`), [() => V(v).trim()]), W(e, t);
			}, l = (e) => {
				var t = Dg();
				q(t, 21, () => V(te), (e) => e.pattern, (e, t) => {
					var n = Eg(), r = I(n), i = I(r), a = R(i, !0), o = R(z(i, 2));
					j(r), q(z(r, 2), 17, () => V(t).items, Yr, (e, t) => {
						var n = Tg(), r = R(n, !0);
						B(() => G(r, V(t).text)), W(e, n);
					}), j(n), B((e) => {
						G(a, V(t).pattern), G(o, `· ${e ?? ""}`);
					}, [() => tc(V(t).items.length, "lesson")]), W(e, n);
				}), j(t), W(e, t);
			};
			K(s, (e) => {
				V(te).length === 0 ? e(c) : e(l, -1);
			}), Fi(o, () => V(v), (e) => F(v, e)), W(e, n);
		},
		$$slots: { default: !0 }
	});
	var zt = z(Rt, 2);
	Sl(zt, {
		title: "Preview",
		get open() {
			return V(pe);
		},
		set open(e) {
			F(pe, e, !0);
		},
		children: (e, t) => {
			var n = Fr(), r = L(n), i = (e) => {
				W(e, kg());
			}, a = (e) => {
				var t = og(), n = R(t);
				B(() => G(n, `Could not load the preview: ${V(ge) ?? ""}`)), W(e, t);
			}, o = (e) => {
				var t = jg(), n = L(t), r = I(n), i = R(r, !0), a = z(r, 2), o = R(a, !0), s = z(a, 2), c = R(s, !0);
				j(n);
				var l = z(n, 2), u = (e) => {
					W(e, Ag());
				};
				K(l, (e) => {
					V(he).matches_default_branch || e(u);
				});
				var d = R(z(l, 2), !0);
				B(() => {
					G(i, V(he).artifact_type), G(o, V(he).path), J(s, 1, di(V(he).live ? "chip ok" : "chip warn")), G(c, V(he).live ? "live" : "not active"), G(d, V(he).body);
				}), W(e, t);
			};
			K(r, (e) => {
				V(me) ? e(i) : V(ge) ? e(a, 1) : V(he) && e(o, 2);
			}), W(e, n);
		},
		$$slots: { default: !0 }
	});
	var Bt = z(zt, 2);
	Sl(Bt, {
		title: "Preview",
		get open() {
			return V(He);
		},
		set open(e) {
			F(He, e, !0);
		},
		children: (e, t) => {
			var n = Fr(), r = L(n), i = (e) => {
				W(e, Mg());
			}, a = (e) => {
				var t = og(), n = R(t);
				B(() => G(n, `Could not load the preview: ${V(qe) ?? ""}`)), W(e, t);
			}, o = (e) => {
				var t = Pg(), n = L(t), r = I(n), i = R(r, !0), a = z(r, 2), o = R(a, !0), s = z(a, 2), c = (e) => {
					W(e, Ng());
				};
				K(s, (e) => {
					V(Ke).truncated && e(c);
				}), j(n);
				var l = R(z(n, 2), !0);
				B(() => {
					G(i, V(Ke).ref), G(o, V(Ke).path), G(l, V(Ke).body);
				}), W(e, t);
			};
			K(r, (e) => {
				V(Ue) ? e(i) : V(qe) ? e(a, 1) : V(Ke) && e(o, 2);
			}), W(e, n);
		},
		$$slots: { default: !0 }
	});
	var Vt = z(Bt, 2);
	Sl(Vt, {
		title: "Queue refinement",
		get open() {
			return V(A);
		},
		set open(e) {
			F(A, e, !0);
		},
		children: (e, t) => {
			var n = Fr(), r = L(n), i = (e) => {
				var t = Lg(), n = L(t), r = R(z(I(n)), !0);
				we(), j(n);
				var i = z(n, 2), a = z(I(i), 2);
				at(a), Y(a, "maxlength", 4e3);
				var o = R(z(a, 2));
				j(i);
				var s = z(i, 2), l = I(s), u = (e) => {
					W(e, Fg());
				}, d = /* @__PURE__ */ M(() => V(c).has(V(Se).pattern)), f = (e) => {
					var t = Ig(), n = L(t), r = z(n, 2);
					H("click", n, Ee), H("click", r, De), W(e, t);
				};
				K(l, (e) => {
					V(d) ? e(u) : e(f, -1);
				}), j(s), B((e) => {
					G(r, V(Se).pattern), a.disabled = e, G(o, `${V(Ce).length ?? ""} / 4000`);
				}, [() => V(c).has(V(Se).pattern)]), Fi(a, () => V(Ce), (e) => F(Ce, e)), W(e, t);
			};
			K(r, (e) => {
				V(Se) && e(i);
			}), W(e, n);
		},
		$$slots: { default: !0 }
	});
	var Ht = z(Vt, 2);
	Sl(Ht, {
		title: "Verify",
		get open() {
			return V(ve);
		},
		set open(e) {
			F(ve, e, !0);
		},
		children: (e, t) => {
			var n = Fr(), r = L(n), i = (e) => {
				W(e, Rg());
			}, a = (e) => {
				var t = og(), n = R(t);
				B(() => G(n, `Could not verify: ${V(be) ?? ""}`)), W(e, t);
			}, o = (e) => {
				var t = Hg(), n = L(t), r = I(n), i = I(r), a = R(i, !0);
				we(2), j(r);
				var o = z(r, 2), s = I(o), c = R(s, !0), l = R(z(s, 2));
				j(o);
				var u = z(o, 2), d = I(u), f = R(d, !0), p = R(z(d, 2));
				j(u);
				var m = z(u, 2), h = (e) => {
					var t = zg(), n = I(t), r = R(n, !0), i = R(z(n, 2));
					j(t), B(() => {
						J(n, 1, di(V(O).offline.gate.fires ? "chip ok" : "chip err")), G(r, V(O).offline.gate.fires ? "pass" : "fail"), G(i, `Gate: ${V(O).offline.gate.verdict ?? ""}`);
					}), W(e, t);
				};
				K(m, (e) => {
					V(O).offline.gate && e(h);
				}), j(n);
				var g = z(n, 4), _ = (e) => {
					var t = og(), n = R(t);
					B(() => G(n, `Type check failed: ${V(O).type_check.error ?? ""}`)), W(e, t);
				}, v = (e) => {
					var t = Jh(), n = R(t);
					B(() => G(n, `Skipped: ${V(O).type_check.skipped ?? ""}`)), W(e, t);
				}, y = (e) => {
					var t = Vg(), n = L(t), r = z(I(n)), i = R(r, !0), a = R(z(r, 2), !0);
					we(), j(n);
					var o = z(n, 2), s = R(o, !0), c = z(o, 2), l = (e) => {
						var t = Bg(), n = I(t), r = R(n);
						j(t), B(() => G(r, `Rehome to ${V(Oe) ?? ""}`)), H("click", n, ke), W(e, t);
					};
					K(c, (e) => {
						V(Oe) && e(l);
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
				V(ye) ? e(i) : V(be) ? e(a, 1) : V(O) && e(o, 2);
			}), W(e, n);
		},
		$$slots: { default: !0 }
	});
	var Ut = z(Ht, 2), Wt = I(Ut), Gt = R(z(I(Wt), 4));
	j(Wt);
	var Kt = z(Wt, 2), qt = I(Kt), Jt = z(I(qt), 2);
	Ai(Jt), we(2), j(qt);
	var Yt = z(qt, 2), Zt = z(I(Yt), 2), Qt = I(Zt);
	Qt.value = Qt.__value = "good";
	var $t = z(Qt);
	$t.value = $t.__value = "bad", j(Zt), Si(Zt), j(Yt);
	var en = z(Yt, 2), tn = z(I(en), 2);
	Ai(tn), we(2), j(en);
	var nn = R(z(en, 2));
	j(Kt), j(Ut), B(() => {
		G(N, V(u)), G(Gt, `Counts towards the scorecard for ${Q.world ?? ""}`);
	}), H("click", $e, Xe), H("click", et, ue), H("click", jt, oe), Fi(Jt, () => V(h), (e) => F(h, e)), Ci(Zt, () => V(_), (e) => F(_, e)), Fi(tn, () => V(g), (e) => F(g, e)), H("click", nn, Ae), W(e, Ze), Ge();
}
wr([
	"click",
	"input",
	"change"
]);
//#endregion
//#region src/panes/Loop.svelte
var Kg = /* @__PURE__ */ U("<div class=\"empty cta svelte-vsjfxp\"><strong class=\"svelte-vsjfxp\"> </strong> Run it once to see reflections, trends and the curriculum plan fill in below. <button class=\"primary\"> </button></div>"), qg = /* @__PURE__ */ U("<tr><td><!></td><td class=\"num\"><!></td><td class=\"num\"><!></td><td class=\"num\"><!></td></tr>"), Jg = /* @__PURE__ */ U("<div class=\"table-wrap\"><table><thead><tr><th>Time</th><th class=\"num\">Reflected</th><th class=\"num\">Failed</th><th class=\"num\">Skipped</th></tr></thead><tbody></tbody></table></div>"), Yg = /* @__PURE__ */ U("<p class=\"notice error\"> </p>"), Xg = /* @__PURE__ */ U("<div class=\"empty\"><strong>No worker run recorded yet.</strong></div>"), Zg = /* @__PURE__ */ U("<tr><td> </td><td class=\"num\"> </td><td> </td><td class=\"num\"> </td></tr>"), Qg = /* @__PURE__ */ U("<div class=\"grid\"><!> <!> <!></div>"), $g = /* @__PURE__ */ U("<span class=\"chip\">threshold <strong> </strong></span>"), e_ = /* @__PURE__ */ U("<li><!></li>"), t_ = /* @__PURE__ */ U("<ul class=\"list\"></ul>"), n_ = /* @__PURE__ */ U("<div class=\"empty\"><strong>Nothing to plan.</strong> No pattern crossed a curriculum threshold this pass.</div>"), r_ = /* @__PURE__ */ U("<div class=\"muted\"> </div>"), i_ = /* @__PURE__ */ U("<a class=\"chip accent\" href=\"#/review\"> </a>"), a_ = /* @__PURE__ */ U("<span class=\"chip\">Decision pending</span>"), o_ = /* @__PURE__ */ U("<div><strong>Feedback:</strong> </div>"), s_ = /* @__PURE__ */ U("<details class=\"plan-detail\"><summary>Evidence and decision details</summary> <div><strong>Decision:</strong> </div> <div><strong>Sources:</strong> </div> <!></details>"), c_ = /* @__PURE__ */ U("<li><div class=\"row__title\"><span class=\"mono grow\"> </span> <span class=\"chip\">count <strong> </strong></span> <span class=\"chip\">watermark <strong> </strong></span></div> <!> <!> <!> <!></li>"), l_ = /* @__PURE__ */ U("<div class=\"section-title\"> <span class=\"chip\"><strong> </strong></span></div> <ul class=\"list\"></ul>", 1), u_ = /* @__PURE__ */ U("<div class=\"toolbar\"><button class=\"primary\">Run worker</button> <button>Run curriculum</button> <button>Refresh</button></div> <!> <!> <div class=\"panel\"><div class=\"panel__head\"><h3>Recent runs</h3></div> <div class=\"panel__body\"><!></div></div> <div class=\"panel\"><div class=\"panel__head\"><h3>14-day trend</h3></div> <div class=\"panel__body\"><!></div></div> <div class=\"panel\"><div class=\"panel__head\"><h3>Curriculum plan</h3> <!></div> <div class=\"panel__body\"><!></div></div>", 1), d_ = {
	hash: "svelte-vsjfxp",
	code: ".cta.svelte-vsjfxp {display:flex;flex-wrap:wrap;align-items:center;gap:0.6rem;margin-bottom:1rem;}.cta.svelte-vsjfxp strong:where(.svelte-vsjfxp) {display:block;width:100%;}"
};
function f_(e, t) {
	We(t, !0), si(e, d_);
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
	var x = u_(), S = L(x), C = I(S), w = z(C, 2), T = z(w, 2);
	j(S);
	var E = z(S, 2), ee = (e) => {
		var t = Kg(), n = I(t), i = R(n, !0), a = z(n, 2), o = R(a, !0);
		j(t), B((e) => {
			G(i, e), a.disabled = V(s), G(o, V(s) ? "Starting..." : "Run once now");
		}, [() => zs(oa.gateway, V(r).done)]), H("click", a, b), W(e, t);
	};
	K(E, (e) => {
		V(r) && !V(r).last_run && e(ee);
	});
	var te = z(E, 2);
	Ac(te, { get status() {
		return V(r);
	} });
	var ne = z(te, 2), D = z(I(ne), 2), re = I(D), ie = (e) => {
		var t = Jg(), n = I(t), r = z(I(n));
		q(r, 20, () => Array.from({ length: 4 }), Yr, (e, t) => {
			var n = qg(), r = I(n);
			Mc(I(r), { width: "11ch" }), j(r);
			var i = z(r);
			Mc(I(i), { width: "2ch" }), j(i);
			var a = z(i);
			Mc(I(a), { width: "2ch" }), j(a);
			var o = z(a);
			Mc(I(o), { width: "2ch" }), j(o), j(n), W(e, n);
		}), j(r), j(n), j(t), W(e, t);
	}, ae = (e) => {
		var t = Yg(), n = R(t);
		B(() => G(n, `Could not load recent runs: ${V(a).error ?? ""}`)), W(e, t);
	}, oe = (e) => {
		W(e, Xg());
	}, se = (e) => {
		var t = Jg(), n = I(t), r = z(I(n));
		q(r, 21, () => V(a).runs, (e) => e.ts, (e, t) => {
			var n = Zg(), r = I(n), i = R(r, !0), a = z(r), o = R(a, !0), s = z(a);
			let c;
			var l = R(s, !0), u = R(z(s), !0);
			j(n), B((e) => {
				G(i, e), G(o, V(t).reflected), c = J(s, 1, "num", null, c, { "error-text": V(t).failed > 0 }), G(l, V(t).failed), G(u, V(t).skipped);
			}, [() => $s(V(t).ts)]), W(e, n);
		}), j(r), j(n), j(t), W(e, t);
	};
	K(re, (e) => {
		V(a).status === "loading" ? e(ie) : V(a).status === "error" ? e(ae, 1) : V(a).runs.length === 0 ? e(oe, 2) : e(se, -1);
	}), j(D), j(ne);
	var ce = z(ne, 2), le = z(I(ce), 2), ue = I(le), de = (e) => {
		var t = Qg(), n = I(t);
		Mc(n, { height: "80px" });
		var r = z(n, 2);
		Mc(r, { height: "80px" }), Mc(z(r, 2), { height: "80px" }), j(t), W(e, t);
	}, fe = (e) => {
		var t = Yg(), n = R(t);
		B(() => G(n, `Could not load history: ${V(o).error ?? ""}`)), W(e, t);
	}, pe = (e) => {
		var t = Qg(), n = I(t);
		{
			let e = /* @__PURE__ */ M(() => [{
				label: "Runs",
				tone: "muted",
				points: V(o).data.series.worker_runs
			}]);
			nl(n, {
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
			nl(r, {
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
			nl(i, {
				title: "Sessions failed",
				height: 80,
				get series() {
					return V(e);
				}
			});
		}
		j(t), W(e, t);
	};
	K(ue, (e) => {
		V(o).status === "loading" ? e(de) : V(o).status === "error" ? e(fe, 1) : e(pe, -1);
	}), j(le), j(ce);
	var me = z(ce, 2), he = I(me), ge = z(I(he), 2), _e = (e) => {
		var t = $g(), n = R(z(I(t)), !0);
		j(t), B(() => G(n, V(i).data.threshold)), W(e, t);
	};
	K(ge, (e) => {
		V(i).status === "ok" && e(_e);
	}), j(he);
	var ve = z(he, 2), ye = I(ve), O = (e) => {
		var t = t_();
		q(t, 20, () => Array.from({ length: 3 }), Yr, (e, t) => {
			var n = e_();
			Mc(I(n), { width: "60%" }), j(n), W(e, n);
		}), j(t), W(e, t);
	}, be = (e) => {
		var t = Yg(), n = R(t);
		B(() => G(n, `Could not load the curriculum plan: ${V(i).error ?? ""}`)), W(e, t);
	}, k = (e) => {
		W(e, n_());
	}, xe = (e) => {
		var t = Fr();
		q(L(t), 17, () => V(l), (e) => e.kind, (e, t) => {
			var n = l_(), r = L(n), i = I(r), a = z(i), o = R(I(a), !0);
			j(a), j(r);
			var s = z(r, 2);
			q(s, 21, () => V(t).actions, (e) => e.pattern, (e, t) => {
				var n = c_(), r = I(n), i = I(r), a = R(i, !0), o = z(i, 2), s = R(z(I(o)), !0);
				j(o);
				var c = z(o, 2), l = R(z(I(c)), !0);
				j(c), j(r);
				var d = z(r, 2), f = (e) => {
					var n = r_(), r = R(n, !0);
					B(() => G(r, V(t).reason)), W(e, n);
				};
				K(d, (e) => {
					V(t).reason && e(f);
				});
				var p = z(d, 2), m = (e) => {
					var n = r_(), r = R(n);
					B(() => G(r, `Feedback: ${V(t).feedback ?? ""}`)), W(e, n);
				};
				K(p, (e) => {
					V(t).feedback && e(m);
				});
				var h = z(p, 2), g = (e) => {
					var n = i_(), r = R(n);
					B(() => G(r, `Open staged ${V(t).proposal.kind === "split" ? "split" : "proposal"}`)), H("click", n, () => Q.openReviewPattern = V(t).proposal.pattern), W(e, n);
				}, _ = (e) => {
					W(e, a_());
				};
				K(h, (e) => {
					V(t).proposal ? e(g) : (V(t).action === "refine" || V(t).action === "escalate") && e(_, 1);
				});
				var v = z(h, 2), y = (e) => {
					var n = s_(), r = z(I(n), 2), i = z(I(r));
					j(r);
					var a = z(r, 2), o = z(I(a));
					j(a);
					var s = z(a, 2), c = (e) => {
						var n = o_(), r = z(I(n));
						j(n), B(() => G(r, ` ${V(t).feedback ?? ""}`)), W(e, n);
					};
					K(s, (e) => {
						V(t).feedback && e(c);
					}), j(n), B((e, n) => {
						G(i, ` ${e ?? ""}${V(t).escalation_proposal ? `, candidate ${V(t).escalation_proposal}` : ""}`), G(o, ` ${n ?? ""}`);
					}, [() => u(V(t).action), () => Vs(V(t))]), W(e, n);
				};
				K(v, (e) => {
					(V(t).action === "promote" || V(t).action === "refine" || V(t).action === "escalate") && e(y);
				}), j(n), B(() => {
					G(a, V(t).pattern), G(s, V(t).count), G(l, V(t).watermark);
				}), W(e, n);
			}), j(s), B((e) => {
				G(i, `${e ?? ""} `), G(o, V(t).actions.length);
			}, [() => u(V(t).kind)]), W(e, n);
		}), W(e, t);
	};
	K(ye, (e) => {
		V(i).status === "loading" ? e(O) : V(i).status === "error" ? e(be, 1) : V(i).data.actions.length === 0 ? e(k, 2) : e(xe, -1);
	}), j(ve), j(me), H("click", C, g), H("click", w, _), H("click", T, d), W(e, x), Ge();
}
wr(["click"]);
//#endregion
//#region src/components/models/types.ts
var p_ = [
	"critic",
	"drafter",
	"judge"
], m_ = {
	critic: "Critic",
	drafter: "Drafter",
	judge: "Judge"
};
function h_(e) {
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
function g_(e) {
	return e.kind === "claude-cli" ? "claude -p" : e.base_url ?? "no base_url set";
}
//#endregion
//#region src/components/models/RoleCard.svelte
var __ = /* @__PURE__ */ U("<span class=\"reach svelte-fo06e5\"><span></span> <span> </span></span>"), v_ = /* @__PURE__ */ U("<!> <div><!></div>", 1), y_ = /* @__PURE__ */ U("<span class=\"mono\"> </span>"), b_ = /* @__PURE__ */ U("<span> </span>"), x_ = /* @__PURE__ */ U("<p> </p>"), S_ = /* @__PURE__ */ U("<p class=\"meta role-card__meta svelte-fo06e5\"><span class=\"mono\"> </span> <!> <!></p> <!>", 1), C_ = /* @__PURE__ */ U("<p class=\"muted\"> </p>"), w_ = /* @__PURE__ */ U("<option> </option>"), T_ = /* @__PURE__ */ U("<div class=\"panel role-card\"><div class=\"panel__head\"><h4> </h4> <span class=\"spacer\"></span> <!></div> <div class=\"panel__body\"><!> <div class=\"role-card__switch-row svelte-fo06e5\"><label class=\"control role-card__switch svelte-fo06e5\"><span>Endpoint</span> <select class=\"svelte-fo06e5\"><option> </option><!></select></label> <button>Apply</button></div></div></div>"), E_ = {
	hash: "svelte-fo06e5",
	code: "\n  /* models */.role-card__meta.svelte-fo06e5 {margin-bottom:0.5rem;}\n\n  /* Reused from Models.svelte's own scoped copy: Svelte styles don't leak\n     across components, so a .reach span rendered inside this component got\n     none of it, and the dot stayed a zero-width inline element with only its\n     box-shadow visible, a thin bar instead of a round dot. */.reach.svelte-fo06e5 {display:inline-flex;align-items:center;gap:0.35rem;font-size:var(--fs-xs);}.role-card__switch-row.svelte-fo06e5 {display:flex;align-items:center;flex-wrap:wrap;gap:0.5rem;margin:0.6rem 0 0.5rem;}.role-card__switch.svelte-fo06e5 {max-width:none;flex:1 1 10rem;min-width:0;margin:0;}\n\n  /* min-width: 0 lets the select shrink inside the flex row instead of\n     forcing the card wider; width: 100% plus the ellipsis then truncates a\n     long endpoint name instead of overflowing the card edge. */.role-card__switch.svelte-fo06e5 select:where(.svelte-fo06e5) {min-width:0;width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}"
};
function D_(e, t) {
	We(t, !0), si(e, E_);
	let n = /* @__PURE__ */ M(() => t.selected), r = /* @__PURE__ */ M(() => t.status ? h_(t.status.reachable) : null);
	var i = T_(), a = I(i), o = I(a), s = R(o, !0), c = z(o, 4), l = (e) => {
		Mc(e, {
			width: "4.5rem",
			height: "1rem"
		});
	}, u = (e) => {
		var t = __(), n = I(t), i = z(n, 2), a = R(i, !0);
		j(t), B(() => {
			J(n, 1, `dot ${V(r).dot ?? ""}`, "svelte-fo06e5"), J(i, 1, di(V(r).tone), "svelte-fo06e5"), G(a, V(r).text);
		}), W(e, t);
	};
	K(c, (e) => {
		t.loading ? e(l) : V(r) && e(u, 1);
	}), j(a);
	var d = z(a, 2), f = I(d), p = (e) => {
		var t = v_(), n = L(t);
		Mc(n, {
			height: "1rem",
			width: "80%"
		});
		var r = z(n, 2);
		vi(r, "", {}, { "margin-top": "0.4rem" }), Mc(I(r), {
			height: "1rem",
			width: "55%"
		}), j(r), W(e, t);
	}, m = (e) => {
		var n = S_(), r = L(n), i = I(r), a = R(i, !0), o = z(i, 2), s = (e) => {
			var n = y_(), r = R(n, !0);
			B(() => G(r, t.model)), W(e, n);
		};
		K(o, (e) => {
			t.model && e(s);
		});
		var c = z(o, 2), l = (e) => {
			var n = b_(), r = R(n, !0);
			B(() => {
				J(n, 1, `chip ${t.local ? "ok" : ""}`), G(r, t.local ? "local" : "hosted");
			}), W(e, n);
		};
		K(c, (e) => {
			t.local !== null && e(l);
		}), j(r);
		var u = z(r, 2), d = (e) => {
			var n = x_(), r = R(n, !0);
			B(() => {
				J(n, 1, `notice ${t.status.reachable === !1 ? "error" : "warn"}`), G(r, t.status.error);
			}), W(e, n);
		};
		K(u, (e) => {
			t.status.error && e(d);
		}), B(() => G(a, t.status.name)), W(e, n);
	}, h = (e) => {
		var n = C_(), r = R(n);
		B((e) => G(r, `No endpoint serves ${e ?? ""} yet.`), [() => t.label.toLowerCase()]), W(e, n);
	};
	K(f, (e) => {
		t.loading ? e(p) : t.status ? e(m, 1) : e(h, -1);
	});
	var g = z(f, 2), _ = I(g), v = z(I(_), 2), y = I(v), b = R(y);
	y.value = y.__value = "", q(z(y), 17, () => t.endpoints, (e) => e.name, (e, t) => {
		var n = w_(), r = R(n, !0), i = {};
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
var O_ = /* @__PURE__ */ U("<span class=\"badge accent\">active</span>"), k_ = /* @__PURE__ */ U("<span class=\"mono\"> </span>"), A_ = /* @__PURE__ */ U("<span class=\"muted\">no key needed</span>"), j_ = /* @__PURE__ */ U("<span class=\"chip\"> </span>"), M_ = /* @__PURE__ */ U("<span class=\"muted\">none</span>"), N_ = /* @__PURE__ */ U("<span class=\"reach svelte-1tid7l6\"><span class=\"dot busy\"></span><span class=\"muted\">Probing&hellip;</span></span>"), P_ = /* @__PURE__ */ U("<p class=\"endpoint-row__error svelte-1tid7l6\"> </p>"), F_ = /* @__PURE__ */ U("<span class=\"reach svelte-1tid7l6\"><span></span> <span> </span></span> <!>", 1), I_ = /* @__PURE__ */ U("<span class=\"muted\">Not checked yet</span>"), L_ = /* @__PURE__ */ U("<tr><td> <!></td><td> </td><td class=\"mono\"> </td><td><!></td><td><!></td><td><!></td><td><button>Probe</button></td></tr>"), R_ = {
	hash: "svelte-1tid7l6",
	code: "\n  /* models */.endpoint-row__error.svelte-1tid7l6 {margin:0.25rem 0 0;color:var(--err);font-size:var(--fs-xs);}\n\n  /* Scoped styles do not reach here from Models.svelte; without this the dot\n     is a zero-width inline span. Same fix as RoleCard. */.reach.svelte-1tid7l6 {display:inline-flex;align-items:center;gap:0.35rem;font-size:var(--fs-xs);}"
};
function z_(e, t) {
	We(t, !0), si(e, R_);
	let n = /* @__PURE__ */ M(() => t.status ? h_(t.status.reachable) : null);
	var r = L_(), i = I(r), a = I(i), o = z(a), s = (e) => {
		W(e, O_());
	};
	K(o, (e) => {
		t.ep.name === t.activeName && e(s);
	}), j(i);
	var c = z(i), l = R(c, !0), u = z(c), d = R(u, !0), f = z(u), p = I(f), m = (e) => {
		var n = k_(), r = R(n, !0);
		B(() => G(r, t.ep.api_key_env)), W(e, n);
	}, h = (e) => {
		W(e, A_());
	};
	K(p, (e) => {
		t.ep.api_key_env ? e(m) : e(h, -1);
	}), j(f);
	var g = z(f), _ = I(g), v = (e) => {
		var n = Fr();
		q(L(n), 16, () => t.status.roles, (e) => e, (e, t) => {
			var n = j_(), r = R(n, !0);
			B(() => G(r, m_[t])), W(e, n);
		}), W(e, n);
	}, y = (e) => {
		W(e, M_());
	};
	K(_, (e) => {
		t.status && t.status.roles.length > 0 ? e(v) : e(y, -1);
	}), j(g);
	var b = z(g), x = I(b), S = (e) => {
		W(e, N_());
	}, C = (e) => {
		var r = F_(), i = L(r), a = I(i), o = z(a, 2), s = R(o, !0);
		j(i);
		var c = z(i, 2), l = (e) => {
			var n = P_(), r = R(n, !0);
			B(() => G(r, t.status.error)), W(e, n);
		};
		K(c, (e) => {
			t.status?.error && e(l);
		}), B(() => {
			J(a, 1, `dot ${V(n).dot ?? ""}`, "svelte-1tid7l6"), J(o, 1, di(V(n).tone), "svelte-1tid7l6"), G(s, V(n).text);
		}), W(e, r);
	}, w = (e) => {
		W(e, I_());
	};
	K(x, (e) => {
		t.probing ? e(S) : V(n) ? e(C, 1) : e(w, -1);
	}), j(b);
	var T = R(z(b));
	j(r), B((e) => {
		G(a, `${t.ep.name ?? ""} `), G(l, t.ep.kind), G(d, e), T.disabled = t.probing;
	}, [() => g_(t.ep)]), H("click", T, function(...e) {
		t.onProbe?.apply(this, e);
	}), W(e, r), Ge();
}
wr(["click"]);
//#endregion
//#region src/panes/Models.svelte
var B_ = /* @__PURE__ */ U("<div class=\"empty\"><strong>llm.yaml defines no endpoints.</strong> Run <code>sil init</code> to write a starter file, then reload this pane.</div>"), V_ = /* @__PURE__ */ U("<button> </button>"), H_ = /* @__PURE__ */ U("<div class=\"panel\"><div class=\"panel__body table-wrap\"><table><thead><tr><th scope=\"col\">Endpoint</th><th scope=\"col\">Kind</th><th scope=\"col\">Base URL</th><th scope=\"col\">Key</th><th scope=\"col\">Roles</th><th scope=\"col\">Reachable</th><th scope=\"col\">Probe</th></tr></thead><tbody></tbody></table></div> <div class=\"panel__body endpoint-actions svelte-1k1ghrl\"></div></div>"), U_ = /* @__PURE__ */ U("<span class=\"control\">Checking every world now</span>"), W_ = /* @__PURE__ */ U("<div class=\"empty\"><strong>No world checked yet.</strong> Use Check all worlds to ask every world which endpoint it would pick and whether that endpoint answers.</div>"), G_ = /* @__PURE__ */ U("<span class=\"chip accent\"> </span> <span class=\"chip\"> </span> <span class=\"mono muted\"> </span> <span class=\"spacer\"></span> <span class=\"reach svelte-1k1ghrl\"><span></span> <span> </span></span>", 1), K_ = /* @__PURE__ */ U("<span class=\"muted\">No active endpoint</span>"), q_ = /* @__PURE__ */ U("<p class=\"notice error\"> </p>"), J_ = /* @__PURE__ */ U("<p class=\"notice warn\"> </p>"), Y_ = /* @__PURE__ */ U("<div class=\"empty\"><strong>This world has no endpoints.</strong> Add one in the advanced editor below, then check again.</div>"), X_ = /* @__PURE__ */ U("<span class=\"badge accent\">active</span>"), Z_ = /* @__PURE__ */ U("<span class=\"chip\"> </span>"), Q_ = /* @__PURE__ */ U("<span class=\"muted\">none</span>"), $_ = /* @__PURE__ */ U("<tr><td> <!></td><td> </td><td class=\"mono\"> </td><td></td><td><span class=\"reach svelte-1k1ghrl\"><span></span> <span> </span></span></td></tr>"), ev = /* @__PURE__ */ U("<div class=\"table-wrap\"><table><thead><tr><th scope=\"col\">Endpoint</th><th scope=\"col\">Kind</th><th scope=\"col\">Address</th><th scope=\"col\">Roles</th><th scope=\"col\">Reachable</th></tr></thead><tbody></tbody></table></div>"), tv = /* @__PURE__ */ U("<!> <!> <!>", 1), nv = /* @__PURE__ */ U("<div class=\"panel\"><div class=\"panel__head\"><h4> </h4> <!></div> <div class=\"panel__body\"><!></div></div>"), rv = /* @__PURE__ */ U("<div class=\"toolbar\"><button>Reload</button> <button>Check endpoints</button></div> <p class=\"section-note\">Each endpoint carries its own model names, so switching provider never rewrites them. llm.yaml stores\n  only the name of the environment variable that holds a key, never the key value itself.</p> <h3 class=\"section-title\">Roles</h3> <div class=\"grid role-cards svelte-1k1ghrl\"></div> <h3 class=\"section-title\">Endpoints</h3> <!> <h3 class=\"section-title\">Provider status by world</h3> <div class=\"toolbar\"><button>Check all worlds</button> <!></div> <!> <!> <details class=\"panel advanced-editor svelte-1k1ghrl\"><summary class=\"svelte-1k1ghrl\">Advanced: edit llm.yaml</summary> <div class=\"panel__body\"><div class=\"field editor svelte-1k1ghrl\"><label for=\"llm-editor\">Endpoints and routing, JSON view</label> <textarea id=\"llm-editor\" spellcheck=\"false\" class=\"svelte-1k1ghrl\"></textarea> <span class=\"hint\">Edited as JSON. It is parsed and validated before it is written back to llm.yaml.</span></div> <div class=\"toolbar\"><button>Reload</button> <button class=\"primary\">Save raw llm.yaml</button></div></div></details>", 1), iv = {
	hash: "svelte-1k1ghrl",
	code: "\n  /* models */.reach.svelte-1k1ghrl {display:inline-flex;align-items:center;gap:0.35rem;font-size:var(--fs-xs);}.role-cards.svelte-1k1ghrl {grid-template-columns:repeat(auto-fit, minmax(16rem, 1fr));margin-bottom:1.1rem;}.endpoint-actions.svelte-1k1ghrl {display:flex;flex-wrap:wrap;gap:0.5rem;border-top:1px solid var(--border);}.advanced-editor.svelte-1k1ghrl {margin-top:1.1rem;}.advanced-editor.svelte-1k1ghrl summary:where(.svelte-1k1ghrl) {cursor:pointer;padding:0.6rem 0.9rem;font-weight:600;}\n\n  /* The editor is the content of its panel, so it drops the .field measure. */.field.editor.svelte-1k1ghrl {max-width:none;}.field.editor.svelte-1k1ghrl textarea:where(.svelte-1k1ghrl) {width:100%;min-height:22rem;resize:vertical;}"
};
function av(e, t) {
	We(t, !0), si(e, iv);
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
			}, `${m_[e]} follows the active endpoint`);
			return;
		}
		try {
			await Z("llm.use", {
				endpoint: t,
				role: e
			}), $(`${m_[e]} now routes to ${t}`, "ok"), await p();
		} catch (n) {
			$(`Could not switch ${m_[e]} to ${t}: ${n.message}`);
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
	var E = rv(), ee = L(E), te = I(ee), ne = z(te, 2);
	j(ee);
	var D = z(ee, 6);
	q(D, 20, () => p_, (e) => e, (e, t) => {
		{
			let n = /* @__PURE__ */ M(() => V(d)[t] ?? ""), r = /* @__PURE__ */ M(() => _(t)), a = /* @__PURE__ */ M(() => v(t)), o = /* @__PURE__ */ M(() => y(t));
			D_(e, {
				get role() {
					return t;
				},
				get label() {
					return m_[t];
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
	}), j(D);
	var re = z(D, 4), ie = (e) => {
		Mc(e, { height: "10rem" });
	}, ae = (e) => {
		W(e, B_());
	}, oe = (e) => {
		var t = H_(), n = I(t), r = I(n), i = z(I(r));
		q(i, 21, () => V(l), (e) => e.name, (e, t) => {
			{
				let n = /* @__PURE__ */ M(() => g(V(t).name)), r = /* @__PURE__ */ M(() => V(c).has(V(t).name));
				z_(e, {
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
			var n = V_(), r = R(n);
			B(() => G(r, `Use ${V(t).name ?? ""} for every role`)), H("click", n, () => x(V(t).name)), W(e, n);
		}), j(a), j(t), W(e, t);
	};
	K(re, (e) => {
		V(i) ? e(ie) : V(l).length === 0 ? e(ae, 1) : e(oe, -1);
	});
	var se = z(re, 4), ce = I(se), le = z(ce, 2), ue = (e) => {
		W(e, U_());
	};
	K(le, (e) => {
		V(s) && e(ue);
	}), j(se);
	var de = z(se, 2), fe = (e) => {
		W(e, W_());
	};
	K(de, (e) => {
		V(o).length === 0 && e(fe);
	});
	var pe = z(de, 2);
	q(pe, 17, () => V(o), (e) => e.world, (e, t) => {
		var n = nv(), r = I(n), i = I(r), a = R(i, !0), o = z(i, 2), s = (e) => {
			let n = /* @__PURE__ */ M(() => T(V(t).status));
			var r = Fr(), i = L(r), a = (e) => {
				let t = /* @__PURE__ */ M(() => h_(V(n).reachable));
				var r = G_(), i = L(r), a = R(i, !0), o = z(i, 2), s = R(o, !0), c = z(o, 2), l = R(c, !0), u = z(c, 4), d = I(u), f = z(d, 2), p = R(f, !0);
				j(u), B((e) => {
					G(a, V(n).name), G(s, V(n).kind), G(l, e), J(d, 1, `dot ${V(t).dot ?? ""}`, "svelte-1k1ghrl"), J(f, 1, di(V(t).tone), "svelte-1k1ghrl"), G(p, V(t).text);
				}, [() => g_(V(n))]), W(e, r);
			}, o = (e) => {
				W(e, K_());
			};
			K(i, (e) => {
				V(n) ? e(a) : e(o, -1);
			}), W(e, r);
		};
		K(o, (e) => {
			V(t).status && e(s);
		}), j(r);
		var c = z(r, 2), l = I(c), u = (e) => {
			var n = q_(), r = R(n);
			B(() => G(r, `Could not read this world: ${V(t).error ?? ""}`)), W(e, n);
		}, d = (e) => {
			let n = /* @__PURE__ */ M(() => T(V(t).status));
			var r = tv(), i = L(r), a = (e) => {
				var n = q_(), r = R(n, !0);
				B(() => G(r, V(t).status.error)), W(e, n);
			};
			K(i, (e) => {
				V(t).status.error && e(a);
			});
			var o = z(i, 2), s = (e) => {
				var t = J_(), r = R(t);
				B(() => G(r, `${V(n).name ?? ""}: ${V(n).error ?? ""}`)), W(e, t);
			};
			K(o, (e) => {
				V(n)?.error && e(s);
			});
			var c = z(o, 2), l = (e) => {
				W(e, Y_());
			}, u = (e) => {
				var n = ev(), r = I(n), i = z(I(r));
				q(i, 21, () => V(t).status.endpoints, (e) => e.name, (e, t) => {
					let n = /* @__PURE__ */ M(() => h_(V(t).reachable));
					var r = $_(), i = I(r), a = I(i), o = z(a), s = (e) => {
						W(e, X_());
					};
					K(o, (e) => {
						V(t).active && e(s);
					}), j(i);
					var c = z(i), l = R(c, !0), u = z(c), d = R(u, !0), f = z(u);
					q(f, 20, () => V(t).roles, (e) => e, (e, t) => {
						var n = Z_(), r = R(n, !0);
						B(() => G(r, m_[t])), W(e, n);
					}, (e) => {
						W(e, Q_());
					}), j(f);
					var p = z(f), m = I(p), h = I(m), g = z(h, 2), _ = R(g, !0);
					j(m), j(p), j(r), B((e) => {
						G(a, `${V(t).name ?? ""} `), G(l, V(t).kind), G(d, e), J(h, 1, `dot ${V(n).dot ?? ""}`, "svelte-1k1ghrl"), J(g, 1, di(V(n).tone), "svelte-1k1ghrl"), G(_, V(n).text);
					}, [() => g_(V(t))]), W(e, r);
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
	var me = z(pe, 2), he = z(I(me), 2), ge = I(he), _e = z(I(ge), 2);
	at(_e), we(2), j(ge);
	var ve = z(ge, 2), ye = I(ve), O = z(ye, 2);
	j(ve), j(he), j(me), B(() => ce.disabled = V(s)), H("click", te, p), H("click", ne, m), H("click", ce, w), Fi(_e, () => V(a), (e) => F(a, e)), H("click", ye, p), H("click", O, C), W(e, E), Ge();
}
wr(["click"]);
//#endregion
//#region src/lib/config-docs.ts
var ov = [
	{
		key: "version",
		title: "Version",
		blurb: "File format marker."
	},
	{
		key: "worlds",
		title: "Worlds",
		blurb: "Separate learning spaces: which repos belong where, and where their artifacts go."
	},
	{
		key: "promotion",
		title: "Promotion",
		blurb: "When a recurring lesson becomes a rule, skill or hook, and when it is redrafted or retired."
	},
	{
		key: "worker",
		title: "Worker",
		blurb: "The background process that reflects on sessions and runs the curriculum."
	},
	{
		key: "web",
		title: "Web console",
		blurb: "Where `sil web` listens."
	},
	{
		key: "alias_semantic",
		title: "Alias second opinion",
		blurb: "Optional model check on suggested pattern aliases."
	},
	{
		key: "state",
		title: "Loop state",
		blurb: "Where logs, documents and the alias map are stored."
	}
], sv = "Absolute or starting with ~/; a relative path is refused.", cv = [
	{
		path: "version",
		type: "integer",
		defaultValue: 1,
		summary: "Format version of config.yaml.",
		detail: "Written by `sil init`. Nothing branches on it today; leave it at 1."
	},
	{
		path: "worlds",
		type: "list of worlds",
		defaultValue: [{ name: "default" }],
		summary: "The learning spaces. Each session is filed under exactly one world.",
		detail: "A world owns a set of repos, its own reflections, ledger, rules and artifacts. Worlds never share lessons. The session's working directory picks the world: the longest matching `repos` prefix wins, and the first world with empty `repos` catches everything else.",
		readBy: "hooks (world for a session), worker, curriculum, review",
		caution: "Names must be unique and no repo may appear in two worlds; save refuses both."
	},
	{
		path: "worlds[].name",
		type: "string: letters, digits, . _ -",
		summary: "The world's name.",
		detail: "Keys the queue, the hook snapshot, the data directory (`worlds/<name>/`) and the world picker in this console."
	},
	{
		path: "worlds[].llm",
		type: "\"cloud\" | \"local\"",
		defaultValue: "cloud",
		summary: "Whether this world may use cloud models.",
		detail: "`local` makes every model role check its model against `local_models` in llm.yaml and refuse anything else, so the world's transcripts never leave the machine. It also disables `promotion.auto_merge` for this world.",
		readBy: "model role resolution, curriculum"
	},
	{
		path: "worlds[].repos",
		type: "list of paths",
		defaultValue: [],
		summary: "Directory prefixes whose sessions belong to this world.",
		detail: "Matched against the session's working directory after resolving symlinks. Longest prefix wins. Empty makes the world the catch-all; only the first catch-all counts.",
		readBy: "hooks, `sil` commands that infer the world from cwd"
	},
	{
		path: "worlds[].target",
		type: "path or null",
		defaultValue: null,
		summary: "Git repo where accepted artifacts are written.",
		detail: "Null uses the built-in repo at `~/.local/share/self-improvement-loop/worlds/<name>/learned`. Point it at another checkout (for example a dotfiles repo) to have skills, nudges, agents and rules land there; pair it with `layout`.",
		readBy: "curriculum, review accept, rules injection"
	},
	{
		path: "worlds[].layout",
		type: "object",
		summary: "Where each artifact type lives inside `target`.",
		detail: "Repo-relative paths. The defaults fit the built-in repo; a V1 dotfiles layout uses `claude/skills`, `claude/hooks/nudges`, `claude/agents`, `global.CLAUDE.md`."
	},
	{
		path: "worlds[].layout.skills_dir",
		type: "repo-relative path",
		defaultValue: "skills",
		summary: "Directory for promoted skills.",
		detail: "Each accepted skill is a folder here; it is also linked into the Claude skills dir so sessions can load it."
	},
	{
		path: "worlds[].layout.nudges_dir",
		type: "repo-relative path",
		defaultValue: "nudges",
		summary: "Directory for promoted nudges (hook-delivered hints).",
		detail: "The hooks dispatch nudges from here as `additionalContext`. They never block a tool call."
	},
	{
		path: "worlds[].layout.agents_dir",
		type: "repo-relative path",
		defaultValue: "agents",
		summary: "Directory for promoted subagent definitions.",
		detail: "Accepted agents are linked into the world's Claude config dir."
	},
	{
		path: "worlds[].layout.rules_file",
		type: "repo-relative path",
		defaultValue: "RULES.md",
		summary: "Markdown file holding promoted rules.",
		detail: "The loop manages one marked block in it. With `rules_inject` on, the hooks serve that file at session start."
	},
	{
		path: "worlds[].layout.ledger",
		type: "repo-relative path",
		defaultValue: "promotions.json",
		summary: "The promotion ledger.",
		detail: "One row per pattern: status (staged, promoted, rejected, retired), counts, timestamps, revisions. The planner reads it to decide what to do next.",
		caution: "Hand edits can make the planner redo or skip work. Prefer `sil` commands."
	},
	{
		path: "worlds[].remote",
		type: "\"none\" | \"push\" | \"pr\"",
		defaultValue: "none",
		summary: "What happens after an accept merges into `target`.",
		detail: "`none` keeps the merge local. `push` pushes the default branch to origin with --force-with-lease. `pr` pushes a branch and opens a pull request with `gh` (gh must be on PATH).",
		readBy: "review accept"
	},
	{
		path: "worlds[].rules_inject",
		type: "boolean",
		defaultValue: !0,
		summary: "Serve the world's rules file to sessions.",
		detail: "On: the hooks put the rules block into the session context, and `sil rules` can import it into CLAUDE.md. Off: rules are still written, nothing serves them.",
		readBy: "SessionStart hook, `sil rules`"
	},
	{
		path: "worlds[].lessons",
		type: "object, optional",
		summary: "How unreviewed lessons reach sessions.",
		detail: "Absent behaves like `{ delivery: inject }`."
	},
	{
		path: "worlds[].lessons.delivery",
		type: "\"inject\" | \"off\"",
		defaultValue: "inject",
		summary: "Serve the critic's fresh, unreviewed lessons.",
		detail: "`inject`: hooks add inbox lessons at SessionStart and UserPromptSubmit, before any human reviews them. `off`: they stay in the inbox until promoted.",
		readBy: "SessionStart and UserPromptSubmit hooks, OpenClaw delivery"
	},
	{
		path: "worlds[].closed_patterns",
		type: "list of pattern slugs, optional",
		summary: "Pattern names the critic may not file lessons under in this world.",
		detail: "Added to the built-in closed list. Use it for catch-all names that keep absorbing unrelated lessons. Absent means none.",
		readBy: "critic"
	},
	{
		path: "worlds[].sync",
		type: "object, optional",
		summary: "Share this world's evidence with other machines through its target repo.",
		detail: "Absent behaves like `{ enabled: false }`. Each machine exports its own reflections and event batches to the `sil-data` branch; only the curator stages and decides."
	},
	{
		path: "worlds[].sync.enabled",
		type: "boolean",
		defaultValue: !1,
		summary: "Turn sync on for this world.",
		detail: "Opt-in per world. Two enabled worlds may not share one target repo."
	},
	{
		path: "worlds[].sync.machine_id",
		type: "slug or null",
		defaultValue: null,
		summary: "This machine's id in the sync tree.",
		detail: "Required when sync is enabled. Keep it stable: another machine's evidence is keyed by it, and changing it orphans this machine's old directory."
	},
	{
		path: "worlds[].sync.push_interval_minutes",
		type: "positive integer",
		defaultValue: 30,
		summary: "Minutes between exchanges with the remote.",
		detail: "When this much time has passed, the machine fetches the `sil-data` branch, merges it and pushes its own batches."
	},
	{
		path: "worlds[].sync.curator",
		type: "boolean",
		defaultValue: !1,
		summary: "This machine stages, accepts and rejects for the world.",
		detail: "True on exactly one machine. The curator counts every machine's reflections and events as evidence; the others only export.",
		caution: "Requires `remote: push` or `pr`."
	},
	{
		path: "worlds[].outline",
		type: "object or null",
		defaultValue: null,
		summary: "Optional export of reflections to an Outline wiki.",
		detail: "Write only. The loop never reads Outline. Null turns the export off.",
		readBy: "worker"
	},
	{
		path: "worlds[].outline.base_url",
		type: "URL",
		summary: "Outline server address.",
		detail: "Base URL of the Outline API host."
	},
	{
		path: "worlds[].outline.api_key_env",
		type: "env var name",
		defaultValue: "OUTLINE_API_KEY",
		summary: "Name of the environment variable holding the API key.",
		detail: "Only the name is stored. The worker reads the key from its own environment; an unset variable is reported as an export error.",
		caution: "Never put the key itself here."
	},
	{
		path: "worlds[].outline.collection_id",
		type: "string",
		summary: "Outline collection that receives the documents.",
		detail: "One document per reflection, titled with the reflection id."
	},
	{
		path: "worlds[].outline.parent_document_id",
		type: "string or null",
		defaultValue: null,
		summary: "Optional parent document to nest the exports under.",
		detail: "Null puts them at the collection root."
	},
	{
		path: "worlds[].llm_config",
		type: "path or null",
		defaultValue: null,
		summary: "A separate llm.yaml for this world.",
		detail: "Null uses the shared `~/.config/self-improvement-loop/llm.yaml`. Set it when one world must use other endpoints or models.",
		readBy: "critic, drafter, judge"
	},
	{
		path: "worlds[].claude_config_dir",
		type: "path or null",
		defaultValue: null,
		summary: "Claude config dir where this world's agents and skills are linked.",
		detail: `Null follows CLAUDE_CONFIG_DIR, else ~/.claude, of whichever process does the linking. ${sv}`
	},
	{
		path: "worlds[].skills_link_dir",
		type: "path or null",
		defaultValue: null,
		summary: "Override where accepted skills are linked.",
		detail: `Null links into \`<claude config dir>/skills\`. Set it for a shared skill dir, for example an OpenClaw gateway's. ${sv}`
	},
	{
		path: "worlds[].skill_inventory_dirs",
		type: "list of paths",
		defaultValue: [],
		summary: "Existing skill dirs the critic reads before drafting.",
		detail: `Lets the critic refine a skill you already have instead of drafting a duplicate. Read only; never written or linked. ${sv}`,
		readBy: "critic, skill-patch"
	},
	{
		path: "worlds[].patch_repo",
		type: "object, optional",
		summary: "A checkout of externally owned skills sil may propose diffs to.",
		detail: "Enables skill-patch proposals. Read only: sil runs rev-parse, ls-tree and cat-file there, never fetch, checkout or any write. Absent means no skill-patch.",
		readBy: "review (skill-patch)"
	},
	{
		path: "worlds[].patch_repo.path",
		type: "path",
		summary: "Where the checkout is.",
		detail: sv
	},
	{
		path: "worlds[].patch_repo.label",
		type: "string",
		summary: "Repo name shown in the proposal.",
		detail: "Display only, for example the repo's GitHub name."
	},
	{
		path: "worlds[].patch_repo.root",
		type: "repo-relative path",
		defaultValue: "skills/",
		summary: "Only files under this dir may be patched.",
		detail: "A proposal touching anything outside it is refused."
	},
	{
		path: "promotion",
		type: "object",
		summary: "Rules for turning recurring lessons into artifacts.",
		detail: "Shared by every world. The curriculum planner reads these on each run."
	},
	{
		path: "promotion.threshold",
		type: "integer, min 1",
		defaultValue: 3,
		summary: "Reflections needed before a pattern is proposed for promotion.",
		detail: "Below it the planner reports `below-threshold`. It is also the minimum growth in failures before a served artifact is proposed for a refine.",
		readBy: "curriculum planner, scorecards"
	},
	{
		path: "promotion.per_run_cap",
		type: "integer, min 1",
		defaultValue: 3,
		summary: "Most patterns drafted in one curriculum run.",
		detail: "The rest wait as `over-cap` for the next run. Each draft costs drafter and judge calls.",
		readBy: "curriculum planner and run"
	},
	{
		path: "promotion.max_rule_chars",
		type: "integer, min 100",
		defaultValue: 500,
		summary: "Longest single rule bullet, its rule tag included.",
		detail: "A longer draft fails the lint and is gated out.",
		readBy: "curriculum lint"
	},
	{
		path: "promotion.max_total_rule_chars",
		type: "integer, min 0",
		defaultValue: 12e3,
		summary: "Size budget for the whole managed rules block.",
		detail: "The block is injected at every session start, so this caps what rules cost in context. A draft that would push the block over is refused before the judge runs. 0 disables the budget.",
		readBy: "curriculum",
		caution: "Lowering it below the current block trims nothing. New rules and redrafts that grow the block are refused until it fits."
	},
	{
		path: "promotion.auto_merge",
		type: "boolean",
		defaultValue: !1,
		summary: "Merge judge-approved drafts without human review.",
		detail: "On: a draft that passes the judge lands on the target's default branch directly. Off: it is staged as a branch for you to accept in Review. Ignored for `llm: local` worlds, for type re-routes and for refines you request by hand.",
		readBy: "curriculum run",
		caution: "Skips the human check. An auto-merge stays local: `remote` applies only to accepts in Review."
	},
	{
		path: "promotion.retire_after_days",
		type: "integer, min 1, days",
		defaultValue: 45,
		summary: "Window after which a promoted artifact can be proposed for retirement.",
		detail: "A promoted artifact that was never served in this window, or still recurs at least as often as before, is marked `retire-candidate`. A human decides; nothing is retired automatically. Logs are kept a little longer than this.",
		readBy: "scorecards, planner, log compaction"
	},
	{
		path: "promotion.observe_min_sessions",
		type: "integer, min 1",
		defaultValue: 20,
		summary: "Sessions needed on the live text before its recurrence rate is trusted.",
		detail: "Counted since the last promotion or revision. Below it the planner reports `observing` instead of redrafting on thin evidence.",
		readBy: "planner, scorecards"
	},
	{
		path: "promotion.observe_max_days",
		type: "integer, min 1, days",
		defaultValue: 14,
		summary: "Longest a pattern may stay `observing`.",
		detail: "Low-traffic patterns may never reach `observe_min_sessions`. After this many days the planner redrafts anyway instead of holding new evidence back.",
		readBy: "planner"
	},
	{
		path: "promotion.max_rewords",
		type: "integer, min 0",
		defaultValue: 2,
		summary: "Redrafts of a promoted artifact before it escalates.",
		detail: "Once used up, a pattern still recurring at a high rate is reported `escalate` for a human instead of being reworded again.",
		readBy: "planner"
	},
	{
		path: "promotion.escalate_ratio",
		type: "number 0 to 1",
		defaultValue: .9,
		summary: "How little a revision must help before escalation.",
		detail: "With rewords used up, the pattern escalates when its rate after the last revision is at least this fraction of its rate before it. 0.9 means less than a 10% drop counts as not helping.",
		readBy: "planner"
	},
	{
		path: "worker",
		type: "object",
		summary: "Background worker settings.",
		detail: "The worker reflects on queued sessions (critic) and runs the curriculum (drafter and judge). Hooks start it; `sil worker` runs it by hand."
	},
	{
		path: "worker.idle_minutes",
		type: "integer, min 0, minutes",
		defaultValue: 10,
		summary: "How long a transcript must sit untouched before it is reflected on.",
		detail: "A session that ended is eligible at once; one still open waits this long so the critic does not read half a session.",
		readBy: "worker"
	},
	{
		path: "worker.curriculum_interval_minutes",
		type: "integer, min 1, minutes",
		defaultValue: 60,
		summary: "How often the curriculum runs per world.",
		detail: "Hooks kick the worker when any world's last curriculum run is older than this.",
		readBy: "hooks (kick), worker"
	},
	{
		path: "worker.curriculum_max_patterns",
		type: "integer, min 0",
		defaultValue: 6,
		summary: "Most patterns one curriculum tick handles.",
		detail: "Stops the queue early so a tick fits its slot. 0 means no limit.",
		readBy: "worker"
	},
	{
		path: "worker.curriculum_max_minutes",
		type: "integer, min 0, minutes",
		defaultValue: 15,
		summary: "Time budget for one curriculum tick.",
		detail: "Provider calls can take minutes each, so this is the bound that matters. Unfinished patterns wait for the next tick. 0 means no limit.",
		readBy: "worker"
	},
	{
		path: "worker.reflect_max_sessions",
		type: "integer, min 0",
		defaultValue: 8,
		summary: "Most sessions reflected in one pass.",
		detail: "Entries past the budget stay pending, untouched. Keeps a large backlog from holding the worker lock for hours. 0 means no limit.",
		readBy: "worker"
	},
	{
		path: "worker.reflect_max_minutes",
		type: "integer, min 0, minutes",
		defaultValue: 20,
		summary: "Time budget for one reflection pass.",
		detail: "Same idea as `reflect_max_sessions`, by time. 0 means no limit.",
		readBy: "worker"
	},
	{
		path: "worker.reflect_max_age_days",
		type: "integer, min 0, days",
		defaultValue: 0,
		summary: "Close pending sessions with no activity for longer than this, without reflecting on them.",
		detail: "A pass takes the newest sessions first, so a backlog larger than the budget would leave the oldest waiting for ever. Also applies to sessions put back with `sil queue requeue`. 0 means never.",
		readBy: "worker"
	},
	{
		path: "worker.min_tool_uses",
		type: "integer, min 0",
		defaultValue: 6,
		summary: "Fewest tool calls a session needs to be worth reflecting on.",
		detail: "Shorter sessions wait while they can still grow, then are retired as `skipped: below min_tool_uses` once ended or untouched for 7 days. Saves critic calls on chat-only sessions.",
		readBy: "worker, OpenClaw queue"
	},
	{
		path: "worker.auto_kick",
		type: "boolean",
		defaultValue: !0,
		summary: "Let hooks start the worker in the background.",
		detail: "On: a hook runs `sil worker --once` when work is pending and no worker is running, throttled. Off: run the worker yourself (launchd, cron or `sil worker`).",
		readBy: "hooks"
	},
	{
		path: "web",
		type: "object",
		summary: "Settings for this console's server.",
		detail: "Read when `sil web` starts. Changes need a restart."
	},
	{
		path: "web.port",
		type: "integer",
		defaultValue: 8766,
		summary: "Port `sil web` listens on.",
		detail: "`sil web --port <n>` overrides it for one run.",
		readBy: "sil web"
	},
	{
		path: "web.host",
		type: "address",
		defaultValue: "127.0.0.1",
		summary: "Interface `sil web` binds to.",
		detail: "Loopback by default. A LAN or tailscale address, or 0.0.0.0, makes the console reachable from other machines; the URL token still guards every operation.",
		readBy: "sil web",
		caution: "A non-loopback bind without a token is refused."
	},
	{
		path: "web.allowed_hosts",
		type: "list of host:port",
		defaultValue: [],
		summary: "Extra Host header values the server accepts.",
		detail: "For names the private address check cannot recognise, such as a tailscale MagicDNS name or a reverse proxy.",
		readBy: "sil web"
	},
	{
		path: "alias_semantic",
		type: "object",
		summary: "Optional model second opinion on alias suggestions.",
		detail: "The deterministic alias suggestions always run. This adds a verdict per candidate from the System One endpoint serving the judge. It never writes an alias, changes a count or touches promotion."
	},
	{
		path: "alias_semantic.enabled",
		type: "boolean",
		defaultValue: !1,
		summary: "Turn the second opinion on.",
		detail: "Sends bounded reflection excerpts to the judge's System One endpoint.",
		readBy: "curriculum (aliases), `sil aliases`",
		caution: "Excerpts leave the machine if that endpoint is remote."
	},
	{
		path: "alias_semantic.max_candidates",
		type: "integer 1 to 100",
		defaultValue: 10,
		summary: "How many suggestions get a verdict.",
		detail: "Taken in suggestion order. The rest stay listed, unassessed."
	},
	{
		path: "alias_semantic.max_reflections_per_pattern",
		type: "integer 1 to 10",
		defaultValue: 2,
		summary: "Reflections quoted per pattern in a request.",
		detail: "More gives the model more context and costs more tokens."
	},
	{
		path: "alias_semantic.max_excerpt_chars",
		type: "integer 80 to 4000",
		defaultValue: 600,
		summary: "Longest excerpt per reflection.",
		detail: "Caps how much text is sent."
	},
	{
		path: "alias_semantic.timeout_s",
		type: "integer 1 to 120, seconds",
		defaultValue: 20,
		summary: "Timeout for one verdict request.",
		detail: "A timed out candidate stays unassessed."
	},
	{
		path: "alias_semantic.concurrency",
		type: "integer 1 to 8",
		defaultValue: 2,
		summary: "Parallel verdict requests.",
		detail: "Raise for speed, lower for a rate-limited endpoint."
	},
	{
		path: "alias_semantic.min_confidence",
		type: "number 0 to 1",
		defaultValue: .6,
		summary: "Confidence below which a verdict reads `unsure`.",
		detail: "Whatever the model picked, a lower confidence is reported as unsure."
	},
	{
		path: "state",
		type: "object",
		summary: "The loop-state storage backend.",
		detail: "Every sil process reads this before it touches loop state. The hook snapshot carries a copy for the hooks."
	},
	{
		path: "state.backend",
		type: "sqlite | postgres",
		defaultValue: "sqlite",
		summary: "Where loop state lives.",
		detail: "sqlite is the local loop-state.sqlite file. postgres is the database named by state.dsn_env, in schema state.schema; it refuses to work until sil state migrate-backend has prepared it, and nothing falls back to SQLite.",
		readBy: "every sil command, the worker, sil web",
		caution: "Changing it does not move any data."
	},
	{
		path: "state.dsn_env",
		type: "environment variable name",
		defaultValue: "SIL_STATE_DATABASE_DSN",
		summary: "The variable that holds the postgres DSN.",
		detail: "The DSN itself never goes in config.yaml. With backend postgres and this variable unset, loading state is a config error.",
		readBy: "every sil command, the worker, sil web"
	},
	{
		path: "state.schema",
		type: "SQL identifier",
		defaultValue: "sil",
		summary: "The postgres schema that holds loop state.",
		detail: "Only used with backend postgres. Lower case letters, digits and underscores, starting with a letter or underscore.",
		readBy: "every sil command, the worker, sil web"
	}
], lv = new Map(cv.map((e) => [e.path, e]));
function uv(e) {
	return e.replace(/\[\d+\]/g, "[]");
}
function dv(e) {
	let t = uv(e), n = lv.get(t);
	if (n) return {
		doc: n,
		exact: !0
	};
	let r = t;
	for (; r;) {
		r = r.endsWith("[]") ? r.slice(0, -2) : r.includes(".") ? r.slice(0, r.lastIndexOf(".")) : "";
		let e = lv.get(r);
		if (e) return {
			doc: e,
			exact: t === `${r}[]`
		};
	}
	return {
		doc: null,
		exact: !1
	};
}
function fv(e) {
	return e.split(/[.[]/, 1)[0] ?? "";
}
function pv(e) {
	let t = "";
	for (let n of e) if (n.kind === "arr") t += `[${n.index}]`;
	else if (n.key !== null) t += t ? `.${n.key}` : n.key;
	else break;
	return t;
}
function mv(e, t, n) {
	let r = [], i = 0;
	for (; i < t && i < e.length;) {
		let t = e[i];
		if (t === "\"") {
			let t = i + 1, a = "";
			for (; t < e.length && e[t] !== "\"" && e[t] !== "\n";) {
				if (e[t] === "\\") {
					a += e[t + 1] ?? "", t += 2;
					continue;
				}
				a += e[t], t++;
			}
			let o = r.at(-1);
			o?.kind === "obj" && o.expectKey && (o.key = a, o.expectKey = !1, n?.(pv(r), i)), i = t + 1;
			continue;
		}
		if (t === "{") r.push({
			kind: "obj",
			key: null,
			expectKey: !0
		});
		else if (t === "[") r.push({
			kind: "arr",
			index: 0
		});
		else if (t === "}" || t === "]") r.pop();
		else if (t === ",") {
			let e = r.at(-1);
			e?.kind === "obj" ? (e.key = null, e.expectKey = !0) : e?.kind === "arr" && e.index++;
		}
		i++;
	}
	return r;
}
function hv(e, t) {
	return pv(mv(e, t));
}
function gv(e, t, n = "") {
	let r = [];
	if (mv(e, e.length, (e, n) => {
		uv(e) === t && r.push({
			concrete: e,
			offset: n
		});
	}), r.length === 0) return null;
	let i = n.match(/^\w+\[\d+\]/)?.[0];
	return ((i ? r.find((e) => e.concrete.startsWith(i)) : void 0) ?? r[0]).offset + 1;
}
function _v(e) {
	return e.split("`").map((e, t) => ({
		code: t % 2 == 1,
		text: e
	})).filter((e) => e.text !== "");
}
function vv(e) {
	return e.replace(/^[^.]+\./, "");
}
function yv(e, t) {
	if (!t) return e;
	let n = e;
	for (let e of t.match(/[^.[\]]+/g) ?? []) {
		if (typeof n != "object" || !n) return;
		n = Array.isArray(n) ? /^\d+$/.test(e) ? n[Number(e)] : void 0 : Object.hasOwn(n, e) ? n[e] : void 0;
	}
	return n;
}
function bv(e, t) {
	return JSON.stringify(e) === JSON.stringify(t);
}
//#endregion
//#region src/components/ConfigDescriptor.svelte
var xv = (e, t = d) => {
	var n = Fr();
	q(L(n), 17, () => _v(t()), Yr, (e, t) => {
		var n = Fr(), r = L(n), i = (e) => {
			var n = Sv(), r = R(n, !0);
			B(() => G(r, V(t).text)), W(e, n);
		}, a = (e) => {
			var n = Pr();
			B(() => G(n, V(t).text)), W(e, n);
		};
		K(r, (e) => {
			V(t).code ? e(i) : e(a, -1);
		}), W(e, n);
	}), W(e, n);
}, Sv = /* @__PURE__ */ U("<code> </code>"), Cv = /* @__PURE__ */ U("<p class=\"muted svelte-1qz9c7p\">Inside <button class=\"link mono svelte-1qz9c7p\"> </button> </p>"), wv = /* @__PURE__ */ U("<p class=\"crumb mono svelte-1qz9c7p\"> </p> <div class=\"notice warn svelte-1qz9c7p\"><strong>Not a config.yaml field.</strong> The schema does not know this key, so saving drops it without an error. Check the spelling against the list below.</div> <!>", 1), Tv = /* @__PURE__ */ U("<dt class=\"svelte-1qz9c7p\">Default</dt> <dd class=\"mono svelte-1qz9c7p\"> </dd>", 1), Ev = /* @__PURE__ */ U("<span class=\"chip changed svelte-1qz9c7p\">changed</span>"), Dv = /* @__PURE__ */ U("<dt class=\"svelte-1qz9c7p\">Now</dt> <dd class=\"mono svelte-1qz9c7p\"> <!></dd>", 1), Ov = /* @__PURE__ */ U("<dt class=\"svelte-1qz9c7p\">Read by</dt> <dd class=\"svelte-1qz9c7p\"> </dd>", 1), kv = /* @__PURE__ */ U("<div class=\"notice warn svelte-1qz9c7p\"><!></div>"), Av = /* @__PURE__ */ U("<p class=\"crumb mono svelte-1qz9c7p\"> </p> <h4 class=\"svelte-1qz9c7p\"><!></h4> <p class=\"svelte-1qz9c7p\"><!></p> <dl class=\"svelte-1qz9c7p\"><dt class=\"svelte-1qz9c7p\">Type</dt> <dd class=\"mono svelte-1qz9c7p\"> </dd> <!> <!> <!></dl> <!>", 1), jv = /* @__PURE__ */ U("<h4 class=\"svelte-1qz9c7p\">Put the caret on a field</h4> <p class=\"muted svelte-1qz9c7p\">Click any key or value in the editor, or pick a field below, to see what it controls, its default and what reads it.</p>", 1), Mv = /* @__PURE__ */ U("<p class=\"hint svelte-1qz9c7p\">The JSON does not parse right now, so current values are hidden. Field lookup still works.</p>"), Nv = /* @__PURE__ */ U("<li><button><span class=\"mono\"> </span> <!> <span class=\"muted svelte-1qz9c7p\"><!></span></button></li>"), Pv = /* @__PURE__ */ U("<details class=\"svelte-1qz9c7p\"><summary class=\"svelte-1qz9c7p\"><strong> </strong> <span class=\"muted svelte-1qz9c7p\"><!></span></summary> <ul class=\"svelte-1qz9c7p\"></ul></details>"), Fv = /* @__PURE__ */ U("<div class=\"descriptor svelte-1qz9c7p\"><section class=\"focus svelte-1qz9c7p\" aria-live=\"polite\"><!> <!></section> <section class=\"index svelte-1qz9c7p\"><input type=\"search\" placeholder=\"Filter fields\" aria-label=\"Filter config fields\" class=\"svelte-1qz9c7p\"/> <!></section></div>"), Iv = {
	hash: "svelte-1qz9c7p",
	code: ".descriptor.svelte-1qz9c7p {display:flex;flex-direction:column;gap:1rem;min-height:0;}.focus.svelte-1qz9c7p {padding:0.85rem 1rem;border:1px solid var(--border);border-radius:var(--r-md);background:var(--surface);}.focus.svelte-1qz9c7p h4:where(.svelte-1qz9c7p) {margin:0.2rem 0 0.4rem;font-size:var(--fs-md);}.focus.svelte-1qz9c7p p:where(.svelte-1qz9c7p) {margin:0 0 0.6rem;color:var(--fg-soft);line-height:1.5;}.crumb.svelte-1qz9c7p {font-size:var(--fs-xs);color:var(--accent) !important;margin-bottom:0.25rem !important;word-break:break-all;}dl.svelte-1qz9c7p {display:grid;grid-template-columns:max-content 1fr;gap:0.3rem 0.8rem;margin:0 0 0.6rem;font-size:var(--fs-sm);}dt.svelte-1qz9c7p {color:var(--muted);}dd.svelte-1qz9c7p {margin:0;word-break:break-word;}.chip.changed.svelte-1qz9c7p {margin-left:0.4rem;background:var(--accent-soft);color:var(--accent);font-size:var(--fs-xs);}.notice.warn.svelte-1qz9c7p {padding:0.5rem 0.7rem;border-radius:var(--r-sm);background:var(--warn-soft);color:var(--fg);font-size:var(--fs-sm);margin-bottom:0.6rem;}.index.svelte-1qz9c7p input:where(.svelte-1qz9c7p) {width:100%;margin-bottom:0.5rem;}.index.svelte-1qz9c7p {overflow:auto;max-height:28rem;}details.svelte-1qz9c7p {border-top:1px solid var(--border);padding:0.4rem 0;}summary.svelte-1qz9c7p {cursor:pointer;font-size:var(--fs-sm);}summary.svelte-1qz9c7p .muted:where(.svelte-1qz9c7p) {margin-left:0.3rem;}ul.svelte-1qz9c7p {list-style:none;margin:0.3rem 0 0;padding:0;}.row.svelte-1qz9c7p {display:flex;flex-wrap:wrap;align-items:baseline;justify-content:flex-start;gap:0.2rem 0.5rem;width:100%;height:auto;padding:0.3rem 0.5rem;border:0;border-radius:var(--r-sm);background:transparent;text-align:left;font-size:var(--fs-sm);cursor:pointer;}.row.svelte-1qz9c7p:hover {background:var(--hover);}.row.active.svelte-1qz9c7p {background:var(--accent-soft);}.row.svelte-1qz9c7p .muted:where(.svelte-1qz9c7p) {flex-basis:100%;font-size:var(--fs-xs);}.link.svelte-1qz9c7p {border:0;background:none;padding:0;height:auto;color:var(--accent);cursor:pointer;text-decoration:underline;}"
};
function Lv(e, t) {
	We(t, !0), si(e, Iv);
	let n = /* @__PURE__ */ P(""), r = /* @__PURE__ */ P(null), i = -1, a = /* @__PURE__ */ M(() => {
		try {
			return {
				ok: !0,
				value: JSON.parse(t.text)
			};
		} catch {
			return { ok: !1 };
		}
	}), o = /* @__PURE__ */ M(() => hv(t.text, t.cursor));
	yn(() => {
		t.cursor !== i && (i = t.cursor, F(r, null));
	});
	let s = /* @__PURE__ */ M(() => V(r) ?? V(o)), c = /* @__PURE__ */ M(() => dv(V(s))), l = /* @__PURE__ */ M(() => V(r) === null && V(o) !== "" && !V(c).exact);
	function u(e, t) {
		if (!V(a).ok) return {
			shown: !1,
			value: void 0,
			changed: !1
		};
		let n = uv(t) === e.path ? t : d(e.path);
		if (n === null) return {
			shown: !1,
			value: void 0,
			changed: !1
		};
		let r = yv(V(a).value, n), i = "defaultValue" in e && r !== void 0 && !bv(r, e.defaultValue);
		return {
			shown: r !== void 0,
			value: r,
			changed: i
		};
	}
	function d(e) {
		if (!e.includes("[]")) return e;
		let t = V(o).match(/^worlds\[(\d+)\]/)?.[1] ?? "0";
		return e.replace("worlds[]", `worlds[${t}]`);
	}
	function f(e) {
		if (e === void 0) return "not set";
		let t = JSON.stringify(e);
		return t.length > 80 ? `${t.slice(0, 77)}...` : t;
	}
	function p(e) {
		F(r, e, !0);
		let n = gv(t.text, e, V(o));
		n !== null && t.onjump(n);
	}
	let m = /* @__PURE__ */ M(() => {
		let e = V(n).trim().toLowerCase();
		return ov.map((t) => ({
			...t,
			fields: cv.filter((n) => fv(n.path) === t.key && (!e || n.path.toLowerCase().includes(e) || n.summary.toLowerCase().includes(e)))
		})).filter((e) => e.fields.length > 0);
	}), h = /* @__PURE__ */ M(() => V(c).doc ? u(V(c).doc, V(s)) : null);
	var g = Fv(), _ = I(g), v = I(_), y = (e) => {
		var t = wv(), n = L(t), r = R(n, !0), i = z(n, 4), a = (e) => {
			var t = Cv(), n = z(I(t)), r = R(n, !0), i = z(n);
			j(t), B(() => {
				G(r, V(c).doc.path), G(i, `: ${V(c).doc.summary ?? ""}`);
			}), H("click", n, () => p(V(c).doc.path)), W(e, t);
		};
		K(i, (e) => {
			V(c).doc && e(a);
		}), B(() => G(r, V(o))), W(e, t);
	}, b = (e) => {
		let t = /* @__PURE__ */ M(() => V(c).doc);
		var n = Av(), r = L(n), i = R(r, !0), a = z(r, 2);
		xv(I(a), () => V(t).summary), j(a);
		var o = z(a, 2);
		xv(I(o), () => V(t).detail), j(o);
		var l = z(o, 2), u = z(I(l), 2), d = R(u, !0), p = z(u, 2), m = (e) => {
			var n = Tv(), r = R(z(L(n), 2), !0);
			B((e) => G(r, e), [() => f(V(t).defaultValue)]), W(e, n);
		};
		K(p, (e) => {
			"defaultValue" in V(t) && e(m);
		});
		var g = z(p, 2), _ = (e) => {
			var t = Dv(), n = z(L(t), 2), r = I(n), i = z(r), a = (e) => {
				W(e, Ev());
			};
			K(i, (e) => {
				V(h).changed && e(a);
			}), j(n), B((e) => G(r, `${e ?? ""} `), [() => f(V(h).value)]), W(e, t);
		};
		K(g, (e) => {
			V(h)?.shown && e(_);
		});
		var v = z(g, 2), y = (e) => {
			var n = Ov(), r = R(z(L(n), 2), !0);
			B(() => G(r, V(t).readBy)), W(e, n);
		};
		K(v, (e) => {
			V(t).readBy && e(y);
		}), j(l);
		var b = z(l, 2), x = (e) => {
			var n = kv();
			xv(I(n), () => V(t).caution), j(n), W(e, n);
		};
		K(b, (e) => {
			V(t).caution && e(x);
		}), B(() => {
			G(i, V(s) || V(t).path), G(d, V(t).type);
		}), W(e, n);
	}, x = (e) => {
		var t = jv();
		we(2), W(e, t);
	};
	K(v, (e) => {
		V(l) ? e(y) : V(c).doc ? e(b, 1) : e(x, -1);
	});
	var S = z(v, 2), C = (e) => {
		W(e, Mv());
	};
	K(S, (e) => {
		V(a).ok || e(C);
	}), j(_);
	var w = z(_, 2), T = I(w);
	Ai(T), q(z(T, 2), 17, () => V(m), (e) => e.key, (e, t) => {
		var r = Pv(), i = I(r), a = I(i), o = R(a, !0), l = z(a, 2);
		xv(I(l), () => V(t).blurb), j(l), j(i);
		var d = z(i, 2);
		q(d, 21, () => V(t).fields, (e) => e.path, (e, t) => {
			let n = /* @__PURE__ */ M(() => u(V(t), V(s)));
			var r = Nv(), i = I(r);
			let a;
			var o = I(i), l = R(o, !0), d = z(o, 2), f = (e) => {
				W(e, Ev());
			};
			K(d, (e) => {
				V(n).changed && e(f);
			});
			var m = z(d, 2);
			xv(I(m), () => V(t).summary), j(m), j(i), j(r), B((e) => {
				a = J(i, 1, "row svelte-1qz9c7p", null, a, { active: V(c).doc?.path === V(t).path }), G(l, e);
			}, [() => vv(V(t).path)]), H("click", i, () => p(V(t).path)), W(e, r);
		}), j(d), j(r), B((e) => {
			r.open = e, G(o, V(t).title);
		}, [() => V(n).trim() !== "" || fv(uv(V(s))) === V(t).key]), W(e, r);
	}), j(w), j(g), Fi(T, () => V(n), (e) => F(n, e)), W(e, g), Ge();
}
wr(["click"]);
//#endregion
//#region src/panes/Worlds.svelte
var Rv = /* @__PURE__ */ U("<span class=\"hint\">Read only: this connection cannot write.</span>"), zv = /* @__PURE__ */ U("<span class=\"hint\">Edited as JSON. Only this gateway's world is shown; saving keeps the other worlds in config.yaml as they are. The <code>web</code> section cannot change here. Saving needs <code>operator.admin</code>.</span>"), Bv = /* @__PURE__ */ U("<span class=\"hint\">Edited as JSON. It is parsed and validated before it is written back to config.yaml.</span>"), Vv = /* @__PURE__ */ U("<button class=\"primary\">Save config</button>"), Hv = /* @__PURE__ */ U("<span class=\"chip\"><strong> </strong> in use</span>"), Uv = /* @__PURE__ */ U("<p class=\"muted\"> </p>"), Wv = /* @__PURE__ */ U("<div class=\"empty\"><strong>No aliases yet.</strong> An alias folds one pattern name into another, so reflections filed under a near duplicate name count towards the canonical pattern. Add the first pair below.</div>"), Gv = /* @__PURE__ */ U("<tr><td class=\"mono\"> </td><td class=\"mono\"> </td><td><button class=\"small danger\">Remove</button></td></tr>"), Kv = /* @__PURE__ */ U("<div class=\"table-wrap\"><table><thead><tr><th scope=\"col\">Alias</th><th scope=\"col\">Canonical pattern</th><th scope=\"col\">Actions</th></tr></thead><tbody></tbody></table></div>"), qv = /* @__PURE__ */ U("<div class=\"config-grid svelte-kk7y8y\"><div class=\"panel svelte-kk7y8y\"><div class=\"panel__head\"><h3>config.yaml</h3> <span class=\"spacer\"></span> <span class=\"muted\">Applies to every world</span></div> <div class=\"panel__body\"><div class=\"field editor svelte-kk7y8y\"><label for=\"config-editor\">Configuration, JSON view</label> <textarea id=\"config-editor\" spellcheck=\"false\" class=\"svelte-kk7y8y\"></textarea> <!></div> <div class=\"toolbar\"><button>Reload</button> <!></div></div></div> <div class=\"panel svelte-kk7y8y\"><div class=\"panel__head\"><h3>What this field does</h3> <span class=\"spacer\"></span> <span class=\"muted\">Follows the caret</span></div> <div class=\"panel__body\"><!></div></div></div> <div class=\"panel svelte-kk7y8y\"><div class=\"panel__head\"><h3>Pattern aliases</h3> <span class=\"badge\"> </span> <!></div> <div class=\"panel__body\"><!> <div class=\"alias-add svelte-kk7y8y\"><div class=\"field svelte-kk7y8y\"><label for=\"alias-name\">Alias</label> <input id=\"alias-name\"/> <span class=\"hint\">The name to fold away</span></div> <div class=\"field svelte-kk7y8y\"><label for=\"alias-canonical\">Canonical pattern</label> <input id=\"alias-canonical\"/> <span class=\"hint\">The name that keeps the count</span></div> <button class=\"primary svelte-kk7y8y\">Add alias</button></div></div></div>", 1), Jv = {
	hash: "svelte-kk7y8y",
	code: "\n  /* Editor and its descriptor side by side; stacked on narrow screens. */.config-grid.svelte-kk7y8y {display:grid;grid-template-columns:minmax(0, 1.4fr) minmax(0, 1fr);gap:1rem;align-items:start;}.config-grid.svelte-kk7y8y > .panel:where(.svelte-kk7y8y) {margin-bottom:0;}.config-grid.svelte-kk7y8y + .panel:where(.svelte-kk7y8y) {margin-top:1rem;}\n\n  @media (max-width: 960px) {.config-grid.svelte-kk7y8y {grid-template-columns:minmax(0, 1fr);}\n  }\n\n  /* The editor is the content of its panel, so it drops the .field measure. */.field.editor.svelte-kk7y8y {max-width:none;}.field.editor.svelte-kk7y8y textarea:where(.svelte-kk7y8y) {width:100%;min-height:22rem;resize:vertical;}.alias-add.svelte-kk7y8y {display:flex;align-items:flex-start;gap:0.75rem;flex-wrap:wrap;margin-top:0.9rem;}.alias-add.svelte-kk7y8y .field:where(.svelte-kk7y8y) {min-width:13rem;max-width:18rem;margin-bottom:0;}\n\n  /* Line the button up with the inputs rather than the labels above them. */.alias-add.svelte-kk7y8y button:where(.svelte-kk7y8y) {margin-top:1.35rem;}"
};
function Yv(e, t) {
	We(t, !0), si(e, Jv);
	let n = /* @__PURE__ */ P(""), r = /* @__PURE__ */ P(0), i = /* @__PURE__ */ P(null), a = /* @__PURE__ */ P(Xt({})), o = /* @__PURE__ */ P(!1), s = /* @__PURE__ */ P(""), c = /* @__PURE__ */ P(""), l = /* @__PURE__ */ M(() => Object.entries(V(a))), u = na;
	async function d() {
		try {
			let e = await Z("config.get", {});
			F(n, JSON.stringify(e, null, 2), !0);
		} catch (e) {
			$(`Could not load config.yaml: ${e.message}`);
		}
	}
	function f() {
		V(i) && F(r, V(i).selectionStart, !0);
	}
	function p(e) {
		let t = V(i);
		if (!t) return;
		t.focus(), t.setSelectionRange(e, e);
		let n = t.value.slice(0, e).split("\n").length - 1, a = parseFloat(getComputedStyle(t).lineHeight) || 18;
		t.scrollTop = Math.max(0, (n - 3) * a), F(r, e, !0);
	}
	async function h() {
		let e;
		try {
			e = JSON.parse(V(n));
		} catch (e) {
			$(`This is not valid JSON, fix it and save again: ${e.message}`);
			return;
		}
		try {
			await Z("config.set", { config: e }), $("config.yaml saved", "ok"), await d();
		} catch (e) {
			$(`Could not save config.yaml: ${e.message}`);
		}
	}
	async function g() {
		try {
			F(a, await Z("aliases.get", { world: Q.world }), !0);
		} catch (e) {
			$(`Could not load the aliases: ${e.message}`);
		} finally {
			F(o, !0);
		}
	}
	async function _(e) {
		let t = { ...V(a) };
		delete t[e];
		try {
			await Z("aliases.set", {
				world: Q.world,
				aliases: t
			}), await g();
		} catch (t) {
			$(`Could not remove ${e}: ${t.message}`);
		}
	}
	async function v() {
		let e = V(s).trim(), t = V(c).trim();
		if (!e || !t) {
			$("Fill in both the alias and the canonical pattern before adding it");
			return;
		}
		let n = {
			...V(a),
			[e]: t
		};
		try {
			await Z("aliases.set", {
				world: Q.world,
				aliases: n
			}), F(s, ""), F(c, ""), await g();
		} catch (t) {
			$(`Could not save ${e}: ${t.message}`);
		}
	}
	Ui(() => {
		d(), g();
	});
	var y = qv(), b = L(y), x = I(b), S = z(I(x), 2), C = I(S), w = z(I(C), 2);
	at(w), Hi(w, (e) => F(i, e), () => V(i));
	var T = z(w, 2), E = (e) => {
		W(e, Rv());
	}, ee = (e) => {
		W(e, zv());
	}, te = (e) => {
		W(e, Bv());
	};
	K(T, (e) => {
		u ? e(E) : oa.gateway ? e(ee, 1) : e(te, -1);
	}), j(C);
	var ne = z(C, 2), D = I(ne), re = z(D, 2), ie = (e) => {
		var t = Vv();
		H("click", t, h), W(e, t);
	};
	K(re, (e) => {
		u || e(ie);
	}), j(ne), j(S), j(x);
	var ae = z(x, 2), oe = z(I(ae), 2);
	Lv(I(oe), {
		get text() {
			return V(n);
		},
		get cursor() {
			return V(r);
		},
		onjump: p
	}), j(oe), j(ae), j(b);
	var se = z(b, 2), ce = I(se), le = z(I(ce), 2), ue = R(le, !0), de = z(le, 2), fe = (e) => {
		var t = Hv(), n = R(I(t), !0);
		we(), j(t), B(() => G(n, V(l).length)), W(e, t);
	};
	K(de, (e) => {
		V(l).length > 0 && e(fe);
	}), j(ce);
	var pe = z(ce, 2), me = I(pe), he = (e) => {
		var t = Uv(), n = R(t);
		B(() => G(n, `Loading the aliases for ${Q.world ?? ""}.`)), W(e, t);
	}, ge = (e) => {
		W(e, Wv());
	}, _e = (e) => {
		var t = Kv(), n = I(t), r = z(I(n));
		q(r, 21, () => V(l), ([e, t]) => e, (e, t) => {
			var n = /* @__PURE__ */ M(() => m(V(t), 2));
			let r = () => V(n)[0], i = () => V(n)[1];
			var a = Gv(), o = I(a), s = R(o, !0), c = z(o), l = R(c, !0), u = R(z(c));
			j(a), B(() => {
				G(s, r()), G(l, i());
			}), H("click", u, () => _(r())), W(e, a);
		}), j(r), j(n), j(t), W(e, t);
	};
	K(me, (e) => {
		V(o) ? V(l).length === 0 ? e(ge, 1) : e(_e, -1) : e(he);
	});
	var ve = z(me, 2), ye = I(ve), O = z(I(ye), 2);
	Ai(O), we(2), j(ye);
	var be = z(ye, 2), k = z(I(be), 2);
	Ai(k), we(2), j(be);
	var xe = z(be, 2);
	j(ve), j(pe), j(se), B(() => {
		w.readOnly = u, G(ue, Q.world);
	}), H("click", w, f), H("keyup", w, f), H("input", w, f), Cr("select", w, f), Cr("focus", w, f), Fi(w, () => V(n), (e) => F(n, e)), H("click", D, d), Fi(O, () => V(s), (e) => F(s, e)), Fi(k, () => V(c), (e) => F(c, e)), H("click", xe, v), W(e, y), Ge();
}
wr([
	"click",
	"keyup",
	"input"
]);
//#endregion
//#region src/vendor/svelte-log-viewer/icons.ts
var Xv = {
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
}, Zv = /* @__PURE__ */ Nr("<path></path>"), Qv = /* @__PURE__ */ Nr("<svg class=\"icon\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"></svg>");
function $v(e, t) {
	We(t, !0);
	let n = X(t, "size", 3, 24), r = /* @__PURE__ */ M(() => Xv[t.name]);
	var i = Qv();
	q(i, 21, () => V(r), Yr, (e, t) => {
		var n = Zv();
		B(() => Y(n, "d", V(t))), W(e, n);
	}), j(i), B(() => {
		Y(i, "width", n()), Y(i, "height", n());
	}), W(e, i), Ge();
}
//#endregion
//#region src/vendor/svelte-log-viewer/internal/ui/EmptyState.svelte
var ey = /* @__PURE__ */ U("<div class=\"icon svelte-scibl1\"><!></div>"), ty = /* @__PURE__ */ U("<p class=\"description svelte-scibl1\"> </p>"), ny = /* @__PURE__ */ U("<div class=\"action svelte-scibl1\"><!></div>"), ry = /* @__PURE__ */ U("<div><!> <p class=\"title svelte-scibl1\"> </p> <!> <!></div>"), iy = {
	hash: "svelte-scibl1",
	code: ".empty.svelte-scibl1 {display:flex;flex-direction:column;align-items:center;justify-content:center;gap:var(--lv-space-2);padding:var(--lv-space-12) var(--lv-space-6);text-align:center;}.compact.svelte-scibl1 {padding:var(--lv-space-6);}.icon.svelte-scibl1 {display:flex;color:var(--lv-text-muted);margin-bottom:var(--lv-space-1);}.title.svelte-scibl1 {font-size:var(--lv-text-14);font-weight:600;}.description.svelte-scibl1 {color:var(--lv-text-secondary);font-size:var(--lv-text-13);max-width:60ch;}.action.svelte-scibl1 {margin-top:var(--lv-space-2);}"
};
function ay(e, t) {
	si(e, iy);
	let n = X(t, "compact", 3, !1);
	var r = ry();
	let i;
	var a = I(r), o = (e) => {
		var n = ey();
		ai(I(n), () => t.icon), j(n), W(e, n);
	};
	K(a, (e) => {
		t.icon && e(o);
	});
	var s = z(a, 2), c = R(s, !0), l = z(s, 2), u = (e) => {
		var n = ty(), r = R(n, !0);
		B(() => G(r, t.description)), W(e, n);
	};
	K(l, (e) => {
		t.description && e(u);
	});
	var d = z(l, 2), f = (e) => {
		var n = ny();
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
var oy = /* @__PURE__ */ U("<a><!></a>"), sy = /* @__PURE__ */ U("<button type=\"button\"><!></button>"), cy = {
	hash: "svelte-l2t36s",
	code: ".icon-button.svelte-l2t36s {display:inline-flex;align-items:center;justify-content:center;border:1px solid transparent;border-radius:var(--lv-radius-md);background:transparent;color:var(--lv-text-secondary);cursor:pointer;flex:none;transition:background-color 0.12s ease,\n      color 0.12s ease;}.md.svelte-l2t36s {width:30px;height:30px;}.sm.svelte-l2t36s {width:24px;height:24px;}.icon-button.svelte-l2t36s:hover:not(:disabled):not(.disabled) {background:var(--lv-surface-hover);color:var(--lv-text-primary);}.secondary.svelte-l2t36s {background:var(--lv-surface-raised);border-color:var(--lv-border-strong);}.danger.svelte-l2t36s:hover:not(:disabled):not(.disabled) {background:var(--lv-danger-subtle);color:var(--lv-danger);}.active.svelte-l2t36s {color:var(--lv-accent);}.icon-button.svelte-l2t36s:disabled,\n  .icon-button.disabled.svelte-l2t36s {opacity:0.45;cursor:not-allowed;}\n\n  /*\n    CSS-only tooltip on the data-tip attribute, ported from the host app's\n    global stylesheet so an icon button's tooltip still works standalone.\n  */[data-tip].svelte-l2t36s {position:relative;}[data-tip].svelte-l2t36s::after {content:attr(data-tip);position:absolute;left:50%;bottom:calc(100% + 6px);transform:translateX(-50%);z-index:70;padding:3px var(--lv-space-2);border:1px solid var(--lv-border-strong);border-radius:var(--lv-radius-sm);background:var(--lv-surface-raised);color:var(--lv-text-primary);font-family:var(--lv-font-sans);font-size:var(--lv-text-12);font-weight:400;line-height:1.4;white-space:nowrap;box-shadow:var(--lv-shadow-sm);opacity:0;visibility:hidden;pointer-events:none;transition:opacity 0.12s ease 0.25s,\n      visibility 0s linear 0.25s;}[data-tip].svelte-l2t36s:hover::after,\n  [data-tip].svelte-l2t36s:focus-visible::after {opacity:1;visibility:visible;}[data-tip=\"\"].svelte-l2t36s::after {content:none;}"
};
function ly(e, t) {
	We(t, !0), si(e, cy);
	let n = X(t, "variant", 3, "ghost"), r = X(t, "size", 3, "md"), i = X(t, "disabled", 3, !1), a = X(t, "active", 3, !1);
	function o(e) {
		if (i()) {
			e.preventDefault(), e.stopPropagation();
			return;
		}
		t.onclick?.(e);
	}
	var s = Fr(), c = L(s), l = (e) => {
		var s = oy();
		let c;
		ai(I(s), () => t.children), j(s), B(() => {
			c = J(s, 1, `icon-button ${n() ?? ""} ${r() ?? ""}`, "svelte-l2t36s", c, {
				active: a(),
				disabled: i()
			}), Y(s, "href", i() ? void 0 : t.href), Y(s, "target", t.target), Y(s, "download", t.download === !0 ? "" : t.download || void 0), Y(s, "rel", t.target === "_blank" ? "noreferrer" : void 0), Y(s, "aria-label", t.label), Y(s, "aria-disabled", i() ? "true" : void 0), Y(s, "data-tip", t.label);
		}), H("click", s, o), W(e, s);
	}, u = (e) => {
		var s = sy();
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
var uy = /* @__PURE__ */ U("<kbd class=\"svelte-13m1ld8\"><!></kbd>"), dy = {
	hash: "svelte-13m1ld8",
	code: "kbd.svelte-13m1ld8 {display:inline-block;min-width:18px;padding:1px var(--lv-space-1);border:1px solid var(--lv-border-strong);border-bottom-width:2px;border-radius:var(--lv-radius-sm);background:var(--lv-surface-raised);color:var(--lv-text-secondary);font-size:11px;line-height:16px;text-align:center;}"
};
function fy(e, t) {
	si(e, dy);
	var n = uy();
	ai(I(n), () => t.children), j(n), W(e, n);
}
//#endregion
//#region src/vendor/svelte-log-viewer/internal/ui/ProgressBar.svelte
var py = /* @__PURE__ */ U("<div role=\"progressbar\"><div></div></div>"), my = {
	hash: "svelte-1pv92bf",
	code: ".track.svelte-1pv92bf {width:100%;height:var(--bar-height);border-radius:999px;background:var(--lv-border);overflow:hidden;}.fill.svelte-1pv92bf {height:100%;border-radius:999px;background:currentColor;transition:width 0.2s ease;}.neutral.svelte-1pv92bf {color:var(--lv-text-muted);}.accent.svelte-1pv92bf {color:var(--lv-accent);}.success.svelte-1pv92bf {color:var(--lv-success);}.warning.svelte-1pv92bf {color:var(--lv-warning);}.danger.svelte-1pv92bf {color:var(--lv-danger);}.info.svelte-1pv92bf {color:var(--lv-info);}.indeterminate.svelte-1pv92bf {width:35%;\n    animation: svelte-1pv92bf-sweep 1.2s ease-in-out infinite;}\n\n  @keyframes svelte-1pv92bf-sweep {\n    0% {\n      transform: translateX(-100%);\n    }\n    100% {\n      transform: translateX(340%);\n    }\n  }\n\n  @media (prefers-reduced-motion: reduce) {.indeterminate.svelte-1pv92bf {\n      animation: none;width:100%;opacity:0.4;}\n  }"
};
function hy(e, t) {
	si(e, my);
	let n = X(t, "value", 3, 0), r = X(t, "tone", 3, "accent"), i = X(t, "indeterminate", 3, !1), a = X(t, "height", 3, 4), o = /* @__PURE__ */ M(() => Math.min(1, Math.max(0, Number.isFinite(n()) ? n() : 0)));
	var s = py(), c = I(s);
	let l;
	j(s), B((e) => {
		J(s, 1, `track ${r() ?? ""}`, "svelte-1pv92bf"), vi(s, `--bar-height: ${a() ?? ""}px`), Y(s, "aria-label", t.label), Y(s, "aria-valuemin", i() ? void 0 : 0), Y(s, "aria-valuemax", i() ? void 0 : 100), Y(s, "aria-valuenow", e), l = J(c, 1, "fill svelte-1pv92bf", null, l, { indeterminate: i() }), vi(c, i() ? "" : `width: ${V(o) * 100}%`);
	}, [() => i() ? void 0 : Math.round(V(o) * 100)]), W(e, s);
}
//#endregion
//#region src/vendor/svelte-log-viewer/internal/ui/Select.svelte
var gy = /* @__PURE__ */ U("<option class=\"svelte-df1zcf\"> </option>"), _y = /* @__PURE__ */ U("<select></select>"), vy = {
	hash: "svelte-df1zcf",
	code: ".select.svelte-df1zcf {width:100%;height:30px;padding:0 var(--lv-space-6) 0 var(--lv-space-2);border:1px solid var(--lv-border-strong);border-radius:var(--lv-radius-md);background:var(--lv-surface-page);color:var(--lv-text-primary);font-size:var(--lv-text-13);appearance:none;background-image:linear-gradient(45deg, transparent 50%, currentColor 50%),\n      linear-gradient(135deg, currentColor 50%, transparent 50%);background-position:calc(100% - 14px) 13px,\n      calc(100% - 9px) 13px;background-size:5px 5px,\n      5px 5px;background-repeat:no-repeat;cursor:pointer;}.select.svelte-df1zcf:hover:not(:disabled) {border-color:var(--lv-text-muted);}.select.svelte-df1zcf:disabled {opacity:0.55;cursor:not-allowed;}.select.svelte-df1zcf option:where(.svelte-df1zcf):disabled {color:var(--lv-text-muted);}.invalid.svelte-df1zcf {border-color:var(--lv-danger);}"
};
function yy(e, t) {
	We(t, !0), si(e, vy);
	let n = X(t, "value", 15, ""), r = X(t, "disabled", 3, !1), i = X(t, "invalid", 3, !1);
	function a(e) {
		t.onchange?.(e.currentTarget.value);
	}
	function o(e) {
		return e.suffix ? `${e.label} · ${e.suffix}` : e.label;
	}
	var s = _y();
	let c;
	q(s, 21, () => t.options, (e) => e.value, (e, t) => {
		var n = gy(), r = R(n, !0), i = {};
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
var by = /* @__PURE__ */ U("<button type=\"button\" class=\"label svelte-x65wyv\" tabindex=\"-1\"> </button>"), xy = /* @__PURE__ */ U("<div><button type=\"button\" role=\"switch\"><span class=\"thumb svelte-x65wyv\"></span></button> <!></div>"), Sy = {
	hash: "svelte-x65wyv",
	code: ".switch-row.svelte-x65wyv {display:inline-flex;align-items:center;gap:var(--lv-space-2);}.switch-row.disabled.svelte-x65wyv {opacity:0.55;}.track.svelte-x65wyv {position:relative;width:30px;height:18px;\n    /* The host app's global `button` rule sets min-height: var(--control-height)\n       (2rem), which otherwise stretches this pill to a near-circle. */min-height:0;padding:0;border:1px solid var(--lv-border-strong);border-radius:999px;background:var(--lv-surface-raised);cursor:pointer;flex:none;transition:background-color 0.15s ease;}.track.on.svelte-x65wyv {background:var(--lv-accent);border-color:var(--lv-accent);}.track.svelte-x65wyv:disabled {cursor:not-allowed;}.thumb.svelte-x65wyv {position:absolute;top:2px;left:2px;width:12px;height:12px;border-radius:50%;background:var(--lv-text-secondary);transition:transform 0.15s ease;}.track.on.svelte-x65wyv .thumb:where(.svelte-x65wyv) {background:var(--lv-on-accent);transform:translateX(12px);}.label.svelte-x65wyv {border:0;background:none;padding:0;font-size:var(--lv-text-13);color:var(--lv-text-primary);cursor:pointer;}"
};
function Cy(e, t) {
	We(t, !0), si(e, Sy);
	let n = X(t, "checked", 15, !1), r = X(t, "disabled", 3, !1);
	function i() {
		r() || (n(!n()), t.onchange?.(n()));
	}
	var a = xy();
	let o;
	var s = I(a);
	let c;
	var l = z(s, 2), u = (e) => {
		var n = by(), a = R(n, !0);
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
var wy = /* @__PURE__ */ U("<input/>"), Ty = {
	hash: "svelte-qjk1z6",
	code: ".input.svelte-qjk1z6 {width:100%;height:30px;padding:0 var(--lv-space-2);border:1px solid var(--lv-border-strong);border-radius:var(--lv-radius-md);background:var(--lv-surface-page);color:var(--lv-text-primary);font-size:var(--lv-text-13);}.input.svelte-qjk1z6::placeholder {color:var(--lv-text-muted);}.input.svelte-qjk1z6:hover:not(:disabled) {border-color:var(--lv-text-muted);}.input.svelte-qjk1z6:disabled {opacity:0.55;cursor:not-allowed;}.mono.svelte-qjk1z6 {font-family:var(--lv-font-mono);font-size:var(--lv-text-12);}.invalid.svelte-qjk1z6 {border-color:var(--lv-danger);}"
};
function Ey(e, t) {
	We(t, !0), si(e, Ty);
	let n = X(t, "value", 15, ""), r = X(t, "type", 3, "text"), i = X(t, "disabled", 3, !1), a = X(t, "readonly", 3, !1), o = X(t, "invalid", 3, !1), s = X(t, "mono", 3, !1), c = X(t, "autocomplete", 3, "off"), l = X(t, "spellcheck", 3, !1), u = X(t, "autofocus", 3, !1), d = X(t, "element", 15, null);
	Ui(() => {
		u() && d()?.focus();
	});
	var f = wy();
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
var Dy = new Intl.NumberFormat("en-US");
function Oy(e) {
	return Dy.format(e);
}
//#endregion
//#region src/vendor/svelte-log-viewer/lines.ts
var ky = "$ ", Ay = /^(PASS|FAIL)(\b|$)/;
function jy(e) {
	if (e.startsWith(ky)) return "command";
	let t = Ay.exec(e);
	return t === null ? "plain" : t[1] === "PASS" ? "pass" : "fail";
}
function My(e) {
	let t = jy(e.text);
	return t === "plain" ? e.stream === "stderr" ? "stderr" : e.stream === "system" ? "system" : "plain" : t;
}
function Ny(e) {
	if (e === "") return "";
	let t = new Date(e);
	if (Number.isNaN(t.getTime())) return "--:--:--.---";
	let n = (e, t = 2) => String(e).padStart(t, "0");
	return `${n(t.getHours())}:${n(t.getMinutes())}:${n(t.getSeconds())}.${n(t.getMilliseconds(), 3)}`;
}
function Py(e) {
	let t = e.slice(e.lastIndexOf("-") + 1);
	return t.length > 0 ? t : e;
}
function Fy(e, t, n) {
	return t !== "all" && e.stream !== t ? !1 : n.length === 0 || e.text.toLowerCase().includes(n);
}
function Iy(e, t, n) {
	let r = n.trim().toLowerCase();
	return t === "all" && r.length === 0 ? e : e.filter((e) => Fy(e, t, r));
}
function Ly(e, t) {
	if (t <= 0 || e.length <= t) return [e];
	let n = [];
	for (let r = 0; r < e.length; r += t) n.push(e.slice(r, r + t));
	return n;
}
function Ry(e) {
	let t = 0;
	for (let n of e) n.text.length > t && (t = n.text.length);
	return t;
}
function zy(e, t) {
	return e.map((e) => {
		let n = [];
		return t.seq && n.push(String(e.seq).padStart(6, " ")), t.timestamps && n.push(Ny(e.ts)), n.push(e.text), n.join(" ");
	}).join("\n");
}
var By = {
	start: 0,
	end: 0,
	offsetTop: 0,
	totalHeight: 0
};
function Vy(e, t, n) {
	return !Number.isFinite(e) || e < t ? t : e > n ? n : e;
}
function Hy(e) {
	let t = Math.max(1, Math.floor(e.rowHeight)), n = Math.max(0, Math.floor(e.count));
	if (n === 0) return By;
	let r = Math.max(0, Math.floor(e.overscan ?? 12)), i = Math.max(0, e.viewportHeight), a = n * t, o = Vy(e.scrollTop, 0, Math.max(0, a - i)), s = Math.floor(o / t), c = Math.ceil(i / t) + 1, l = Math.max(0, s - r);
	return {
		start: l,
		end: Math.min(n, s + c + r),
		offsetTop: l * t,
		totalHeight: a
	};
}
function Uy(e, t) {
	return !Number.isFinite(t) || t <= 0 ? 1 : Math.max(1, Math.ceil(e / t));
}
function Wy(e, t, n) {
	let r = Math.max(1, Math.floor(n)), i = new Int32Array(e.length + 1), a = 0;
	for (let n = 0; n < e.length; n += 1) i[n] = a, a += Uy(e[n], t) * r;
	return i[e.length] = a, i;
}
function Gy(e, t) {
	let n = e.length - 1;
	if (n <= 0) return 0;
	let r = 0, i = n - 1;
	for (; r < i;) {
		let n = r + i + 1 >> 1;
		e[n] <= t ? r = n : i = n - 1;
	}
	return r;
}
function Ky(e) {
	let t = e.offsets.length - 1;
	if (t <= 0) return By;
	let n = Math.max(0, Math.floor(e.overscan ?? 12)), r = Math.max(0, e.viewportHeight), i = e.offsets[t], a = Vy(e.scrollTop, 0, Math.max(0, i - r)), o = Gy(e.offsets, a), s = Gy(e.offsets, a + r), c = Math.max(0, o - n);
	return {
		start: c,
		end: Math.min(t, s + 1 + n),
		offsetTop: e.offsets[c],
		totalHeight: i
	};
}
//#endregion
//#region src/vendor/svelte-log-viewer/labels.ts
var qy = {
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
	noMatchDescription: (e) => `${Oy(e)} lines are buffered. Clear the filter to see them.`,
	jumpToLatest: "Jump to latest",
	following: "Following"
}, Jy = /* @__PURE__ */ U("<div class=\"filters svelte-18qi5sk\"><!></div>"), Yy = /* @__PURE__ */ U("<span class=\"matched svelte-18qi5sk\"> </span> <!>", 1), Xy = /* @__PURE__ */ U("<span class=\"matched svelte-18qi5sk\"> </span>"), Zy = /* @__PURE__ */ U("<div class=\"extra svelte-18qi5sk\"><!></div>"), Qy = /* @__PURE__ */ U("<div class=\"notice svelte-18qi5sk\"><!> <span> </span></div>"), $y = /* @__PURE__ */ U("<div class=\"notice static svelte-18qi5sk\"><span> </span></div>"), eb = /* @__PURE__ */ U("<div class=\"blank svelte-18qi5sk\"><!></div>"), tb = /* @__PURE__ */ U("<span class=\"seq svelte-18qi5sk\"> </span>"), nb = /* @__PURE__ */ U("<span class=\"time svelte-18qi5sk\"> </span>"), rb = /* @__PURE__ */ U("<span class=\"source svelte-18qi5sk\"> </span>"), ib = /* @__PURE__ */ U("<span class=\"chunk svelte-18qi5sk\"> </span>"), ab = /* @__PURE__ */ U("<div><!> <!> <!> <span class=\"text svelte-18qi5sk\"><!></span></div>"), ob = /* @__PURE__ */ U("<div class=\"canvas svelte-18qi5sk\"><div class=\"slice svelte-18qi5sk\"></div></div>"), sb = /* @__PURE__ */ U("<button class=\"jump svelte-18qi5sk\" type=\"button\"><!> </button>"), cb = /* @__PURE__ */ U("<span class=\"tailing svelte-18qi5sk\"> </span>"), lb = /* @__PURE__ */ U("<div class=\"log-viewer svelte-18qi5sk\"><div class=\"toolbar svelte-18qi5sk\"><!> <div class=\"stream svelte-18qi5sk\"><!></div> <!> <div class=\"filter svelte-18qi5sk\"><!></div> <!> <div class=\"spacer svelte-18qi5sk\"></div> <div class=\"toggles svelte-18qi5sk\"><!> <!> <!> <!> <!></div> <!></div> <!> <div class=\"viewport svelte-18qi5sk\"><!> <span class=\"ruler svelte-18qi5sk\" aria-hidden=\"true\">0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000</span></div> <div class=\"footer svelte-18qi5sk\"><span class=\"hint svelte-18qi5sk\"><!> latest <!> top <!> filter</span> <!></div></div>"), ub = {
	hash: "svelte-18qi5sk",
	code: "\n  /*\n    No overflow clipping here: the toolbar tooltips open above the box and a\n    clip would cut them off. The toolbar and footer round their own corners.\n  */.log-viewer.svelte-18qi5sk {\n    /*\n      Design tokens. Each falls back to the host's own token (--border etc.),\n      then to the dark theme default, so the component renders with no host\n      CSS at all. Every rule below reads --lv-*; override either level.\n    */--lv-surface-page: var(--surface-page, #0d0f13);--lv-surface-panel: var(--surface-panel, #14171d);--lv-surface-raised: var(--surface-raised, #1b1f27);--lv-surface-hover: var(--surface-hover, #212632);--lv-border: var(--border, #262b35);--lv-border-strong: var(--border-strong, #363d4a);--lv-text-primary: var(--text-primary, #e6e9ef);--lv-text-secondary: var(--text-secondary, #a3acbd);--lv-text-muted: var(--text-muted, #6f7889);--lv-accent: var(--accent, #4c8dff);--lv-accent-subtle: var(--accent-subtle, #17243d);--lv-accent-text: var(--accent-text, #8fb8ff);--lv-on-accent: var(--on-accent, #0b1220);--lv-success: var(--success, #3fb950);--lv-warning: var(--warning, #d29922);--lv-danger: var(--danger, #f4574c);--lv-danger-subtle: var(--danger-subtle, #2d1516);--lv-info: var(--info, #58a6ff);--lv-radius-sm: var(--radius-sm, 4px);--lv-radius-md: var(--radius-md, 6px);--lv-radius-lg: var(--radius-lg, 8px);--lv-space-1: var(--space-1, 4px);--lv-space-2: var(--space-2, 8px);--lv-space-3: var(--space-3, 12px);--lv-space-6: var(--space-6, 24px);--lv-space-12: var(--space-12, 48px);--lv-font-sans: var(--font-sans, Inter, system-ui, -apple-system, \"Segoe UI\", sans-serif);--lv-font-mono: var(--font-mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);--lv-text-12: var(--text-12, 12px);--lv-text-13: var(--text-13, 13px);--lv-text-14: var(--text-14, 14px);--lv-shadow-sm: var(--shadow-sm, 0 1px 2px rgb(0 0 0 / 0.3));display:flex;flex-direction:column;border:1px solid var(--lv-border);border-radius:var(--lv-radius-lg);background:var(--lv-surface-page);}.toolbar.svelte-18qi5sk {display:flex;align-items:center;gap:var(--lv-space-2);padding:var(--lv-space-2) var(--lv-space-3);border-bottom:1px solid var(--lv-border);border-radius:calc(var(--lv-radius-lg) - 1px) calc(var(--lv-radius-lg) - 1px) 0 0;background:var(--lv-surface-panel);flex-wrap:wrap;}.stream.svelte-18qi5sk {width:132px;flex:none;}.filters.svelte-18qi5sk {display:flex;align-items:center;flex-wrap:wrap;gap:var(--lv-space-2);flex:none;}.filter.svelte-18qi5sk {width:220px;flex:none;}.matched.svelte-18qi5sk {color:var(--lv-text-secondary);font-size:var(--lv-text-12);font-variant-numeric:tabular-nums;white-space:nowrap;}.spacer.svelte-18qi5sk {flex:1;min-width:var(--lv-space-2);}.toggles.svelte-18qi5sk,\n  .extra.svelte-18qi5sk {display:flex;align-items:center;gap:var(--lv-space-1);flex:none;}.extra.svelte-18qi5sk {gap:var(--lv-space-2);padding-left:var(--lv-space-2);border-left:1px solid var(--lv-border);}.notice.svelte-18qi5sk {display:flex;flex-direction:column;gap:var(--lv-space-1);padding:var(--lv-space-2) var(--lv-space-3);border-bottom:1px solid var(--lv-border);background:var(--lv-surface-panel);color:var(--lv-text-secondary);font-size:var(--lv-text-12);}.notice.static.svelte-18qi5sk {color:var(--lv-warning);}.viewport.svelte-18qi5sk {position:relative;overflow:auto;overflow-anchor:none;contain:layout paint;font-family:var(--lv-font-mono);font-size:var(--lv-text-12);line-height:20px;}.canvas.svelte-18qi5sk {position:relative;width:100%;}.slice.svelte-18qi5sk {position:absolute;top:0;left:0;width:100%;will-change:transform;}.row.svelte-18qi5sk {display:flex;align-items:flex-start;gap:var(--lv-space-2);height:20px;padding:0 var(--lv-space-3) 0 var(--lv-space-2);border-left:2px solid transparent;white-space:pre;}.row.wrapped.svelte-18qi5sk {height:auto;}.row.svelte-18qi5sk:hover {background:var(--lv-surface-hover);}.seq.svelte-18qi5sk,\n  .time.svelte-18qi5sk,\n  .source.svelte-18qi5sk {flex:none;color:var(--lv-text-muted);text-align:right;user-select:none;font-variant-numeric:tabular-nums;overflow:hidden;}.time.svelte-18qi5sk,\n  .source.svelte-18qi5sk {text-align:left;}.source.svelte-18qi5sk {display:flex;gap:var(--lv-space-1);white-space:nowrap;}.text.svelte-18qi5sk {flex:1;min-width:0;color:var(--lv-text-primary);}.chunk.svelte-18qi5sk {display:block;height:20px;}\n\n  /* Stream and verdict tints. The left bar is the stream marker. */.row.stderr.svelte-18qi5sk {border-left-color:var(--lv-warning);}.row.stderr.svelte-18qi5sk .text:where(.svelte-18qi5sk) {color:var(--lv-warning);}.row.system.svelte-18qi5sk .text:where(.svelte-18qi5sk) {color:var(--lv-text-muted);font-style:italic;}.row.command.svelte-18qi5sk {border-left-color:var(--lv-accent);background:var(--lv-accent-subtle);}.row.command.svelte-18qi5sk .text:where(.svelte-18qi5sk) {color:var(--lv-accent-text);}.row.pass.svelte-18qi5sk {border-left-color:var(--lv-success);}.row.pass.svelte-18qi5sk .text:where(.svelte-18qi5sk) {color:var(--lv-success);}.row.fail.svelte-18qi5sk {border-left-color:var(--lv-danger);}.row.fail.svelte-18qi5sk .text:where(.svelte-18qi5sk) {color:var(--lv-danger);}.blank.svelte-18qi5sk {display:flex;align-items:center;justify-content:center;height:100%;min-height:160px;\n    /* The viewport is monospace for the rows; the empty state is prose. */font-family:var(--lv-font-sans);font-size:var(--lv-text-14);line-height:1.5;}\n\n  /* Off screen 100 character strip, measured to get the real character width. */.ruler.svelte-18qi5sk {position:absolute;top:0;left:0;visibility:hidden;pointer-events:none;white-space:pre;}.footer.svelte-18qi5sk {display:flex;align-items:center;justify-content:space-between;gap:var(--lv-space-3);padding:var(--lv-space-1) var(--lv-space-3);border-top:1px solid var(--lv-border);border-radius:0 0 calc(var(--lv-radius-lg) - 1px) calc(var(--lv-radius-lg) - 1px);background:var(--lv-surface-panel);min-height:28px;}.hint.svelte-18qi5sk {display:flex;align-items:center;gap:var(--lv-space-1);color:var(--lv-text-muted);font-size:var(--lv-text-12);}.tailing.svelte-18qi5sk {color:var(--lv-accent-text);font-size:var(--lv-text-12);}.jump.svelte-18qi5sk {display:inline-flex;align-items:center;gap:var(--lv-space-1);height:22px;padding:0 var(--lv-space-2);border:1px solid var(--lv-accent);border-radius:999px;background:var(--lv-accent-subtle);color:var(--lv-accent-text);font-size:var(--lv-text-12);cursor:pointer;}.jump.svelte-18qi5sk:hover {background:var(--lv-accent);color:var(--lv-on-accent);}\n\n  @media (max-width: 899px) {.filter.svelte-18qi5sk {width:160px;}.hint.svelte-18qi5sk {display:none;}\n  }"
};
function db(e, t) {
	let n = Ir();
	We(t, !0), si(e, ub);
	let r = X(t, "follow", 15, !0), i = X(t, "showSource", 3, !1), a = X(t, "paused", 3, !1), o = X(t, "height", 3, "min(64vh, 720px)"), s = X(t, "fill", 3, !1), c = X(t, "loading", 3, !1), l = X(t, "capped", 3, !1), u = X(t, "emptyTitle", 3, "No output yet"), d = X(t, "emptyDescription", 3, "Lines appear here as soon as the source writes them."), f = /* @__PURE__ */ M(() => ({
		...qy,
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
	]), m = /* @__PURE__ */ P(null), h = /* @__PURE__ */ P(null), g = /* @__PURE__ */ P("all"), _ = /* @__PURE__ */ P(""), v = /* @__PURE__ */ P(!1), y = /* @__PURE__ */ P(!0), b = /* @__PURE__ */ P(!0), x = /* @__PURE__ */ P(!1), S = /* @__PURE__ */ P(0), C = /* @__PURE__ */ P(0), w = /* @__PURE__ */ P(0), T = /* @__PURE__ */ P(7.2), E = /* @__PURE__ */ P(null), ee = null, te = /* @__PURE__ */ M(() => V(g)), ne = /* @__PURE__ */ M(() => a() && V(E) !== null ? V(E) : t.lines), D = /* @__PURE__ */ M(() => Iy(V(ne), V(te), V(_))), re = /* @__PURE__ */ M(() => V(te) !== "all" || V(_).trim().length > 0), ie = /* @__PURE__ */ M(() => Math.max(3, String(V(D).length > 0 ? V(D)[V(D).length - 1].seq : 0).length)), ae = /* @__PURE__ */ M(() => V(b) ? Math.ceil(V(ie) * V(T)) + 14 : 0), oe = /* @__PURE__ */ M(() => V(y) ? Math.ceil(12 * V(T)) + 12 : 0), se = /* @__PURE__ */ M(() => i() ? Math.ceil(18 * V(T)) + 12 : 0), ce = /* @__PURE__ */ M(() => Math.max(0, V(w) - V(ae) - V(oe) - V(se) - 28)), le = /* @__PURE__ */ M(() => Math.max(20, Math.floor(V(ce) / V(T)) - 1)), ue = /* @__PURE__ */ M(() => {
		if (!V(v) || V(D).length === 0) return null;
		let e = new Int32Array(V(D).length);
		for (let t = 0; t < V(D).length; t += 1) e[t] = V(D)[t].text.length;
		return Wy(e, V(le), 20);
	}), de = /* @__PURE__ */ M(() => V(ue) === null ? V(D).length * 20 : V(ue)[V(ue).length - 1]), fe = /* @__PURE__ */ M(() => V(ue) === null ? Hy({
		scrollTop: V(S),
		viewportHeight: V(C),
		rowHeight: 20,
		count: V(D).length,
		overscan: 12
	}) : Ky({
		scrollTop: V(S),
		viewportHeight: V(C),
		offsets: V(ue),
		overscan: 12
	})), pe = /* @__PURE__ */ M(() => V(D).slice(V(fe).start, V(fe).end)), me = /* @__PURE__ */ M(() => V(v) ? 0 : V(ae) + V(oe) + V(se) + 28 + Math.ceil((Ry(V(D)) + 2) * V(T)));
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
		V(D).length, V(de), !a() && r() && V(m) !== null && (V(m).scrollTop = V(m).scrollHeight, F(S, V(m).scrollTop, !0));
	});
	function he() {
		if (V(m) === null) return;
		F(S, V(m).scrollTop, !0);
		let e = V(m).scrollHeight - V(m).scrollTop - V(m).clientHeight <= 4;
		r() !== e && r(e);
	}
	function ge() {
		r(!0), V(m) !== null && (V(m).scrollTop = V(m).scrollHeight, F(S, V(m).scrollTop, !0));
	}
	function _e() {
		r(!1), V(m) !== null && (V(m).scrollTop = 0, F(S, 0));
	}
	function ve() {
		F(g, "all"), F(_, "");
	}
	async function ye() {
		try {
			await navigator.clipboard.writeText(zy(V(D), {
				timestamps: V(y),
				seq: V(b)
			})), F(x, !0), ee !== null && clearTimeout(ee), ee = setTimeout(() => F(x, !1), 1500);
		} catch {
			F(x, !1);
		}
	}
	function O(e) {
		return e instanceof HTMLElement ? e.isContentEditable ? !0 : [
			"INPUT",
			"TEXTAREA",
			"SELECT"
		].includes(e.tagName) : !1;
	}
	function be(e) {
		if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
		let t = O(e.target);
		if (e.key === "/" && !t) {
			e.preventDefault();
			let t = document.getElementById(n);
			t instanceof HTMLInputElement && (t.focus(), t.select());
			return;
		}
		if (e.key === "Escape" && t && V(re)) {
			ve();
			return;
		}
		t || (e.key === "End" ? (e.preventDefault(), ge()) : e.key === "Home" && (e.preventDefault(), _e()));
	}
	var k = lb();
	Cr("keydown", $t, be);
	var xe = I(k), A = I(xe);
	Cy(A, {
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
	yy(I(Se), {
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
		var n = Jy();
		ai(I(n), () => t.filters), j(n), W(e, n);
	};
	K(Ce, (e) => {
		t.filters && e(Te);
	});
	var Ee = z(Ce, 2);
	Ey(I(Ee), {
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
		var t = Yy(), n = L(t), r = R(n);
		ly(z(n, 2), {
			size: "sm",
			get label() {
				return V(f).clearFilter;
			},
			onclick: ve,
			children: (e, t) => {
				$v(e, {
					name: "FilterX",
					size: 13
				});
			},
			$$slots: { default: !0 }
		}), B((e, t) => G(r, `${e ?? ""} of ${t ?? ""}`), [() => Oy(V(D).length), () => Oy(V(ne).length)]), W(e, t);
	}, ke = (e) => {
		var t = Xy(), n = R(t);
		B((e) => G(n, `${e ?? ""} ${V(f).lines ?? ""}`), [() => Oy(V(D).length)]), W(e, t);
	};
	K(De, (e) => {
		V(re) ? e(Oe) : e(ke, -1);
	});
	var Ae = z(De, 4), je = I(Ae);
	{
		let e = /* @__PURE__ */ M(() => V(v) ? V(f).wrapOff : V(f).wrapOn);
		ly(je, {
			size: "sm",
			get label() {
				return V(e);
			},
			get active() {
				return V(v);
			},
			onclick: () => F(v, !V(v)),
			children: (e, t) => {
				$v(e, {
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
		ly(Me, {
			size: "sm",
			get label() {
				return V(e);
			},
			get active() {
				return V(y);
			},
			onclick: () => F(y, !V(y)),
			children: (e, t) => {
				$v(e, {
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
		ly(Ne, {
			size: "sm",
			get label() {
				return V(e);
			},
			get active() {
				return V(b);
			},
			onclick: () => F(b, !V(b)),
			children: (e, t) => {
				$v(e, {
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
		ly(Pe, {
			size: "sm",
			get label() {
				return V(e);
			},
			onclick: ye,
			children: (e, t) => {
				var n = Fr(), r = L(n), i = (e) => {
					$v(e, {
						name: "Check",
						size: 13
					});
				}, a = (e) => {
					$v(e, {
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
		ly(e, {
			size: "sm",
			get label() {
				return V(f).download;
			},
			get href() {
				return t.downloadUrl;
			},
			download: !0,
			children: (e, t) => {
				$v(e, {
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
		var n = Zy();
		ai(I(n), () => t.actions), j(n), W(e, n);
	};
	K(Le, (e) => {
		t.actions && e(Re);
	}), j(xe);
	var ze = z(xe, 2), Be = (e) => {
		var t = Qy(), n = I(t);
		hy(n, {
			indeterminate: !0,
			get label() {
				return V(f).loadingHistory;
			},
			height: 2
		});
		var r = R(z(n, 2), !0);
		j(t), B(() => G(r, V(f).loadingHistory)), W(e, t);
	}, Ve = (e) => {
		var t = $y(), n = R(I(t), !0);
		j(t), B(() => G(n, V(f).cappedNotice)), W(e, t);
	};
	K(ze, (e) => {
		c() ? e(Be) : l() && e(Ve, 1);
	});
	var He = z(ze, 2), Ue = I(He), Ke = (e) => {
		var t = eb(), n = I(t), r = (e) => {
			ay(e, {
				get title() {
					return u();
				},
				get description() {
					return d();
				},
				compact: !0,
				icon: (e) => {
					$v(e, {
						name: "ScrollText",
						size: 24
					});
				},
				$$slots: { icon: !0 }
			});
		}, i = (e) => {
			{
				let t = /* @__PURE__ */ M(() => V(f).noMatchDescription(V(ne).length));
				ay(e, {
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
			V(ne).length === 0 ? e(r) : e(i, -1);
		}), j(t), W(e, t);
	}, qe = (e) => {
		var n = ob();
		let r;
		var a = I(n);
		q(a, 21, () => V(pe), (e) => `${e.source ?? ""}:${e.seq}`, (e, n) => {
			var r = ab();
			let a;
			var o = I(r), s = (e) => {
				var t = tb(), r = R(t, !0);
				B(() => {
					vi(t, `width: ${V(ae) ?? ""}px`), G(r, V(n).seq);
				}), W(e, t);
			};
			K(o, (e) => {
				V(b) && e(s);
			});
			var c = z(o, 2), l = (e) => {
				var t = nb(), r = R(t, !0);
				B((e) => {
					vi(t, `width: ${V(oe) ?? ""}px`), G(r, e);
				}, [() => Ny(V(n).ts)]), W(e, t);
			};
			K(c, (e) => {
				V(y) && e(l);
			});
			var u = z(c, 2), d = (e) => {
				var r = rb(), i = R(r, !0);
				B((e) => {
					vi(r, `width: ${V(se) ?? ""}px`), Y(r, "title", V(n).source), G(i, e);
				}, [() => t.labelOf ? t.labelOf(V(n).source ?? "") : Py(V(n).source ?? "")]), W(e, r);
			};
			K(u, (e) => {
				i() && e(d);
			});
			var f = z(u, 2), p = I(f), m = (e) => {
				var t = Fr();
				q(L(t), 17, () => Ly(V(n).text, V(le)), Yr, (e, t) => {
					var n = ib(), r = R(n, !0);
					B(() => G(r, V(t))), W(e, n);
				}), W(e, t);
			}, h = (e) => {
				var t = Pr();
				B(() => G(t, V(n).text)), W(e, t);
			};
			K(p, (e) => {
				V(v) ? e(m) : e(h, -1);
			}), j(f), j(r), B((e) => a = J(r, 1, `row ${e ?? ""}`, "svelte-18qi5sk", a, { wrapped: V(v) }), [() => My(V(n))]), W(e, r);
		}), j(a), j(n), B(() => {
			r = vi(n, `height: ${V(de) ?? ""}px`, r, { "min-width": V(me) > 0 ? `${V(me)}px` : void 0 }), vi(a, `transform: translateY(${V(fe).offsetTop ?? ""}px)`);
		}), W(e, n);
	};
	K(Ue, (e) => {
		V(D).length === 0 ? e(Ke) : e(qe, -1);
	}), Hi(z(Ue, 2), (e) => F(h, e), () => V(h)), j(He), Hi(He, (e) => F(m, e), () => V(m));
	var Je = z(He, 2), Ye = I(Je), Xe = I(Ye);
	fy(Xe, {
		children: (e, t) => {
			we(), W(e, Pr("End"));
		},
		$$slots: { default: !0 }
	});
	var Ze = z(Xe, 2);
	fy(Ze, {
		children: (e, t) => {
			we(), W(e, Pr("Home"));
		},
		$$slots: { default: !0 }
	}), fy(z(Ze, 2), {
		children: (e, t) => {
			we(), W(e, Pr("/"));
		},
		$$slots: { default: !0 }
	}), we(), j(Ye);
	var Qe = z(Ye, 2), $e = (e) => {
		var n = sb(), r = I(n);
		$v(r, {
			name: "ArrowDownToLine",
			size: 13
		});
		var i = z(r);
		j(n), B(() => G(i, ` ${V(f).jumpToLatest ?? ""}${t.live ? "" : " line"}`)), H("click", n, ge), W(e, n);
	}, et = (e) => {
		var t = cb(), n = R(t, !0);
		B(() => G(n, V(f).following)), W(e, t);
	};
	K(Qe, (e) => {
		r() ? t.live && e(et, 1) : e($e);
	}), j(Je), j(k), B(() => vi(He, s() ? `height: ${o()}` : `max-height: ${o()}`)), Cr("scroll", He, he), W(e, k), Ge();
}
wr(["click"]);
//#endregion
//#region src/lib/stream.ts
function fb(e) {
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
async function pb(e, t, n) {
	let r = va("api/logs/stream");
	r.searchParams.set("name", e);
	let i = await oa.fetch(r, {
		headers: da(),
		signal: n
	});
	if (!i.ok || !i.body) throw Error(`log stream: HTTP ${i.status}`);
	let a = fb((e, n) => {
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
var mb = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})?)\s+(.*)$/s, hb = /(\berror|\bfail|\bfatal\b|\bexception\b|\btraceback\b|\bdenied\b|\brefused\b|\bcould not\b|\bcannot\b|\bunable\b)/i, gb = /(\bwarn|\bretry|\bretries\b|\bstale\b|\bslow\b|\bskip|\btimeout\b|\btimed out\b|\bexpired\b|\bnot queued\b)/i, _b = /\b[\w.]+\s*=\s*(0|0\.0+|false|none|null)(?=\s|$)/gi, vb = new Intl.DateTimeFormat(void 0, {
	hour12: !1,
	hour: "2-digit",
	minute: "2-digit",
	second: "2-digit"
});
function yb(e) {
	let t = e.replace(_b, " ");
	return hb.test(t) ? "error" : gb.test(t) ? "warn" : "info";
}
function bb(e) {
	let t = new Date(e);
	return Number.isNaN(t.getTime()) ? "" : vb.format(t);
}
function xb(e) {
	return typeof e == "string" ? e : JSON.stringify(e) ?? String(e);
}
function Sb(e) {
	return Object.entries(e).filter(([e]) => e !== "ts").map(([e, t]) => `${e}=${xb(t)}`).join(" ");
}
function Cb(e, t) {
	if (e.startsWith("{")) try {
		let n = JSON.parse(e);
		if (n && typeof n == "object" && !Array.isArray(n)) {
			let r = n, i = typeof r.ts == "string" ? r.ts : "", a = Sb(r);
			return {
				index: t,
				time: i ? bb(i) : "",
				iso: i,
				text: a,
				level: yb(a),
				raw: e
			};
		}
	} catch {}
	let n = mb.exec(e);
	if (n) {
		let r = n[1], i = n[2];
		return {
			index: t,
			time: bb(r),
			iso: r,
			text: i,
			level: yb(i),
			raw: e
		};
	}
	return {
		index: t,
		time: "",
		iso: "",
		text: e,
		level: yb(e),
		raw: e
	};
}
function wb(e, t, n) {
	let r = Cb(e, t);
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
var Tb = /* @__PURE__ */ U("<button type=\"button\" class=\"svelte-csaoik\"> </button>"), Eb = /* @__PURE__ */ U("<span class=\"chip warn\">Reconnecting</span>"), Db = /* @__PURE__ */ U("<span class=\"chip ok\">Live</span>"), Ob = /* @__PURE__ */ U("<span class=\"muted\">Waiting for this log file.</span>"), kb = /* @__PURE__ */ U("<p class=\"error-text\"> </p>"), Ab = /* @__PURE__ */ U("<div class=\"toolbar log-toolbar svelte-csaoik\"><div class=\"segmented log-picker svelte-csaoik\" role=\"group\" aria-label=\"Log source\"></div> <span class=\"toolbar__spacer\"></span> <!> <!></div> <!> <!>", 1), jb = {
	hash: "svelte-csaoik",
	code: ".log-toolbar.svelte-csaoik {margin-bottom:0.75rem;}.log-picker.svelte-csaoik button:where(.svelte-csaoik) {width:auto;min-width:4.5rem;padding:0 0.55rem;text-transform:capitalize;}"
};
function Mb(e, t) {
	We(t, !0), si(e, jb);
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
		let n = [...V(o), wb(e, g, t)];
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
		p = t, F(s, !0), F(c, !1), F(d, null), pb(e, {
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
	var C = Ab(), w = L(C), T = I(w);
	q(T, 21, () => n, Yr, (e, t) => {
		var n = Tb(), r = R(n, !0);
		B(() => {
			Y(n, "aria-pressed", V(a) === V(t)), G(r, V(t));
		}), H("click", n, () => S(V(t))), W(e, n);
	}), j(T);
	var E = z(T, 4), ee = (e) => {
		W(e, Eb());
	}, te = (e) => {
		W(e, Db());
	};
	K(E, (e) => {
		V(c) ? e(ee) : V(s) && e(te, 1);
	});
	var ne = z(E, 2), D = (e) => {
		W(e, Ob());
	};
	K(ne, (e) => {
		V(u) && e(D);
	}), j(w);
	var re = z(w, 2), ie = (e) => {
		var t = kb(), n = R(t);
		B(() => G(n, `Log stream error: ${V(d) ?? ""}`)), W(e, t);
	};
	K(re, (e) => {
		V(d) && e(ie);
	}), db(z(re, 2), {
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
var Nb = /* @__PURE__ */ U("<span class=\"rail__count\"> </span>"), Pb = /* @__PURE__ */ U("<a><!> <span class=\"rail__text\"> </span> <!></a>"), Fb = /* @__PURE__ */ U("<div class=\"rail__group\"><p class=\"rail__label\"> </p> <!></div>"), Ib = /* @__PURE__ */ U("<button type=\"button\"><!></button>"), Lb = /* @__PURE__ */ U("<a target=\"_blank\" rel=\"noopener\">Open review</a>"), Rb = /* @__PURE__ */ U("<span class=\"chip warn\" title=\"A reload cannot fix this: the process runs the bundle it started with. Restart `sil web`.\">Server older than build</span>"), zb = /* @__PURE__ */ U("<option> </option>"), Bb = /* @__PURE__ */ U("<button class=\"primary small\" title=\"A newer plugin build is on disk. Reload to run it.\"><!>New build: reload</button>"), Vb = /* @__PURE__ */ U("<button class=\"icon-button ghost\" aria-label=\"Reload UI\" title=\"Reload the UI from disk.\"><!></button>"), Hb = /* @__PURE__ */ U("<div><aside class=\"rail\" id=\"rail\"><div class=\"brand\"><span class=\"brand__mark\" aria-hidden=\"true\">sil</span> <span class=\"brand__text\"><span class=\"brand__name\">Self-improvement loop</span> <span class=\"brand__version\" title=\"self-improvement-loop version\"></span></span></div> <nav class=\"rail__nav\" aria-label=\"Panes\"></nav> <div class=\"rail__foot\"><p class=\"status-line\"><span></span> <span> </span></p> <div class=\"segmented\" role=\"group\" aria-label=\"Theme\"></div> <p class=\"rail__note\">Local console. Nothing here leaves this machine until you push a branch.</p></div></aside> <button class=\"scrim\" type=\"button\" aria-label=\"Close navigation\" tabindex=\"-1\"></button> <div class=\"column\"><header class=\"topbar\"><button class=\"icon-button ghost menu-button\" type=\"button\" aria-label=\"Open navigation\" aria-controls=\"rail\"><!></button> <p class=\"crumbs\"><span class=\"crumbs__world\"> </span> <span class=\"crumbs__world\" aria-hidden=\"true\">/</span> <strong> </strong></p> <div class=\"topbar__tools\"><!> <!> <label class=\"visually-hidden\" for=\"world-select\">World</label> <select id=\"world-select\" title=\"World\"></select> <!></div></header> <main><div class=\"page-head\"><h1> </h1> <p> </p></div> <div class=\"pane-transition\"><!></div></main></div></div> <!>", 1);
function Ub(e, t) {
	We(t, !0);
	let n = {
		overview: {
			title: "Overview",
			blurb: "Where the loop stands right now, and what waits for you.",
			component: bl
		},
		queue: {
			title: "Queue",
			blurb: "Sessions the hook recorded, waiting for the worker to reflect on them.",
			component: ql
		},
		reflections: {
			title: "Reflections",
			blurb: "What the loop learned from each session, grouped by pattern.",
			component: fd
		},
		review: {
			title: "Review",
			blurb: "Accept, reject or rehome the proposals staged for this world.",
			component: of
		},
		artifacts: {
			title: "Artifacts",
			blurb: "Promoted skills, hooks, rules and agents, with how they perform.",
			component: Gg
		},
		loop: {
			title: "Loop",
			blurb: "Run the worker or the curriculum, and read the dry-run plan first.",
			component: f_
		},
		models: {
			title: "Models",
			blurb: "Endpoints and the model each role calls. Keys stay in your environment.",
			component: av
		},
		worlds: {
			title: "Worlds",
			blurb: Bs(oa.gateway),
			component: Yv
		},
		logs: {
			title: "Logs",
			blurb: "Live tail of the hook, worker, web and curriculum logs.",
			component: Mb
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
	let p = /* @__PURE__ */ P(""), m = /* @__PURE__ */ P("Checking the worker"), h = /* @__PURE__ */ P(null), g = Hs, _ = null, v = null, y = 0, b = -1, x = /* @__PURE__ */ P(null), S = /* @__PURE__ */ P(null), C = /* @__PURE__ */ P(!1), w = /* @__PURE__ */ M(() => V(S) !== null && V(S) !== V(x));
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
	async function ne(e = !1) {
		let { run: t, next: n } = Us(g, e);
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
			let { rerun: e, next: t } = Ws(g);
			g = t, e && ne(!0);
		}
	}
	async function D() {
		try {
			let e = await Z("health.build", {});
			F(x, V(x) ?? e.build, !0), F(S, e.build, !0), F(C, e.server_stale, !0);
		} catch {}
	}
	Ui(() => {
		oa.gateway || (pa(), ga()), window.addEventListener("hashchange", T), te().then(() => ne(!0)), oa.gateway || D();
		let e = As(() => Os(V(u))), t = matchMedia("(min-width: 45.0625rem)"), n = () => t.matches && F(o, !1);
		t.addEventListener("change", n);
		let r = setInterval(ne, 1e4), i = oa.gateway ? void 0 : setInterval(D, 3e4);
		return () => {
			window.removeEventListener("hashchange", T), e(), t.removeEventListener("change", n), clearInterval(r), clearInterval(i);
		};
	}), yn(() => {
		V(a), Q.world;
		let e = Q.statusSeq, t = e !== b;
		b = e, ne(t);
	});
	let re = /* @__PURE__ */ M(() => n[V(a)]), ie = /* @__PURE__ */ M(() => V(re).component), ae = /* @__PURE__ */ M(() => V(h) ?? 0);
	var oe = Hb();
	Cr("keydown", $t, (e) => e.key === "Escape" && l());
	var se = L(oe);
	let ce;
	var le = I(se), ue = I(le), de = z(I(ue), 2), fe = z(I(de), 2);
	fe.textContent = "v1.12.9", j(de), j(ue);
	var pe = z(ue, 2);
	q(pe, 21, () => r, Yr, (e, t) => {
		var r = Fb(), i = I(r), o = R(i, !0);
		q(z(i, 2), 17, () => V(t).names, Yr, (e, t) => {
			var r = Pb();
			let i;
			var o = I(r);
			qs(o, { get name() {
				return V(t);
			} });
			var s = z(o, 2), c = R(s, !0), l = z(s, 2), u = (e) => {
				var t = Nb(), n = R(t, !0);
				B(() => {
					Y(t, "aria-label", `${V(ae)} waiting`), G(n, V(ae));
				}), W(e, t);
			};
			K(l, (e) => {
				V(t) === "review" && V(ae) > 0 && e(u);
			}), j(r), B(() => {
				Y(r, "href", `#/${V(t)}`), i = J(r, 1, "rail__link", null, i, { "is-active": V(t) === V(a) }), Y(r, "aria-current", V(t) === V(a) ? "page" : void 0), Y(r, "title", n[V(t)].title), Y(r, "aria-label", V(t) === "review" && V(ae) > 0 ? `${n[V(t)].title}, ${V(ae)} waiting` : n[V(t)].title), G(c, n[V(t)].title);
			}), W(e, r);
		}), j(r), B(() => G(o, V(t).label)), W(e, r);
	}), j(pe);
	var me = z(pe, 2), he = I(me), ge = I(he), _e = R(z(ge, 2), !0);
	j(he);
	var ve = z(he, 2);
	q(ve, 21, () => Cs, Yr, (e, t) => {
		var n = Ib();
		qs(I(n), {
			get name() {
				return V(t);
			},
			size: 14
		}), j(n), B(() => {
			Y(n, "aria-pressed", V(u) === V(t)), Y(n, "aria-label", d[V(t)]), Y(n, "title", d[V(t)]);
		}), H("click", n, () => f(V(t))), W(e, n);
	}), j(ve), we(2), j(me), j(le), Hi(le, (e) => F(s, e), () => V(s));
	var ye = z(le, 2), O = z(ye, 2), be = I(O), k = I(be);
	qs(I(k), { name: "menu" }), j(k), Hi(k, (e) => F(c, e), () => V(c));
	var xe = z(k, 2), A = I(xe), Se = R(A, !0), Ce = R(z(A, 4), !0);
	j(xe);
	var Te = z(xe, 2), Ee = I(Te), De = (e) => {
		var t = Lb();
		B((e) => Y(t, "href", e), [() => aa(window.location)]), W(e, t);
	};
	K(Ee, (e) => {
		na && !oa.gateway && e(De);
	});
	var Oe = z(Ee, 2), ke = (e) => {
		W(e, Rb());
	};
	K(Oe, (e) => {
		V(C) && e(ke);
	});
	var Ae = z(Oe, 4);
	q(Ae, 21, () => Q.worldNames, Yr, (e, t) => {
		var n = zb(), r = R(n, !0), i = {};
		B(() => {
			G(r, V(t)), i !== (i = V(t)) && (n.value = (n.__value = i) ?? "");
		}), W(e, n);
	}), j(Ae);
	var je;
	Si(Ae);
	var Me = z(Ae, 2), Ne = (e) => {}, Pe = (e) => {
		var t = Bb();
		qs(I(t), {
			name: "reload",
			size: 13
		}), we(), j(t), H("click", t, () => ha(V(S))), W(e, t);
	}, Fe = (e) => {
		var t = Vb();
		qs(I(t), { name: "reload" }), j(t), H("click", t, () => ha(V(S))), W(e, t);
	};
	K(Me, (e) => {
		oa.gateway ? e(Ne) : V(w) ? e(Pe, 1) : e(Fe, -1);
	}), j(Te), j(be);
	var Ie = z(be, 2), Le = I(Ie), Re = I(Le), ze = R(Re, !0), Be = R(z(Re, 2), !0);
	j(Le);
	var Ve = z(Le, 2);
	Jr(I(Ve), () => `${V(a)}:${Q.world}`, (e) => {
		var t = Fr();
		oi(L(t), () => V(ie), (e, t) => {
			t(e, {});
		}), W(e, t);
	}), j(Ve), j(Ie), j(O), j(se), Ys(z(se, 2), {}), B(() => {
		ce = J(se, 1, "app", null, ce, { "nav-open": V(o) }), Y(he, "title", V(m)), J(ge, 1, `dot ${V(p)}`), G(_e, V(m)), O.inert = V(o), Y(k, "aria-expanded", V(o)), G(Se, Q.world), G(Ce, V(re).title), je !== (je = Q.world) && (Ae.value = (Ae.__value = je) ?? "", xi(Ae, je)), G(ze, V(re).title), G(Be, V(re).blurb);
	}), H("click", ye, l), H("click", k, () => F(o, !0)), H("change", Ae, ee), W(e, oe), Ge();
}
wr(["click", "change"]);
//#endregion
//#region src/lib/scope-css.ts
var Wb = /:root(?![\w-])/g, Gb = /\[data-theme=(["']?)dark\1\]/g, Kb = /(^|[}\s;])body(?=\s*\{)/g;
function qb(e, t) {
	return e.replace(Gb, ":host([data-theme=\"dark\"])").replace(Wb, ":host").replace(Kb, `$1.${t}`);
}
//#endregion
//#region src/gateway/transport.ts
var Jb = "http://sil.gateway.invalid/", Yb = 2e3, Xb = 2e3;
function Zb(e, t) {
	return new Response(JSON.stringify(t), {
		status: e,
		headers: { "content-type": "application/json" }
	});
}
function Qb(e) {
	return e?.reason instanceof Error ? e.reason : new DOMException("The operation was aborted.", "AbortError");
}
async function $b(e, t, n, r) {
	if (r?.aborted) throw Qb(r);
	let i, a = e("plugins.sessionAction", {
		pluginId: Gi,
		actionId: t,
		payload: n
	});
	try {
		i = r ? await Promise.race([a, new Promise((e, t) => r.addEventListener("abort", () => t(Qb(r)), { once: !0 }))]) : await a;
	} catch (e) {
		if (r?.aborted) throw Qb(r);
		return Zb(502, { detail: `gateway: ${e instanceof Error ? e.message : String(e)}` });
	}
	let o = i;
	if (o?.ok !== !0) return Zb(502, { detail: typeof o?.error == "string" ? o.error : "gateway returned an invalid reply" });
	let s = o.result ?? {}, c = typeof s.body == "string" ? s.body : Array.isArray(s.chunks) && s.chunks.every((e) => typeof e == "string") ? s.chunks.join("") : null;
	return typeof s.status != "number" || c === null ? Zb(502, { detail: "gateway returned an invalid reply" }) : new Response(c, {
		status: s.status,
		headers: { "content-type": "application/json" }
	});
}
function ex(e, t) {
	let n = e instanceof Request ? e.url : String(e);
	return {
		url: new URL(n, Jb),
		method: (t?.method ?? (e instanceof Request ? e.method : "GET")).toUpperCase(),
		body: t?.body,
		signal: t?.signal ?? (e instanceof Request ? e.signal : void 0)
	};
}
function tx(e, t) {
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
function nx(e, t, n, r) {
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
				let n = await $b(e, Zi("logs.tail", "read"), {
					path: "api/logs/tail",
					query: {
						name: t,
						lines: String(Xb)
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
				} else if (i.size > u) for (let e of tx(l, i.lines)) c("line", { line: e });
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
function rx(e, t = {}) {
	return async (n, r) => {
		let { url: i, method: a, body: o, signal: s } = ex(n, r), c = i.pathname.replace(/^\//, "");
		if (!Yi(c)) return Zb(404, { detail: `not a sil web API path: /${c}` });
		if (c === "api/logs/stream") return a === "GET" ? nx(e, i.searchParams.get("name") ?? "", s, t.logPollMs ?? Yb) : Zb(405, { detail: "method not allowed" });
		let l = Xi(c);
		if (a === "GET" || a === "HEAD") return $b(e, Zi(l, "read"), {
			path: c,
			query: Object.fromEntries(i.searchParams)
		}, s);
		if (a !== "POST") return Zb(405, { detail: "method not allowed" });
		let u;
		try {
			u = typeof o == "string" && o !== "" ? JSON.parse(o) : {};
		} catch {
			return Zb(400, { detail: "request body is not JSON" });
		}
		return $b(e, Zi(l, "local"), {
			path: c,
			body: u
		}, s);
	};
}
//#endregion
//#region src/gateway/entry.ts
var ix = "sil-console", ax = "sil-gateway", ox = `
.${ax} { height: 100%; overflow: auto; position: relative; }
.${ax} .app { min-height: 100%; }
.${ax} .rail { height: auto; max-height: 100%; }
`;
function sx(e, t) {
	let n = document.createElement("div");
	n.style.display = "block", n.style.height = "100%", t.appendChild(n);
	let r = n.attachShadow({ mode: "open" }), i = document.createElement("style");
	i.textContent = qb(Qi, ax) + ox;
	let a = document.createElement("div");
	a.className = ax;
	let o = document.createElement("div"), s = document.createElement("div");
	a.append(o, s), r.append(i, a), sa({
		gateway: !0,
		fetch: rx((t, n) => e.request(t, n)),
		base: () => Jb,
		overlayRoot: () => s,
		themeRoot: () => n
	}), ia(!e.connection.canWrite), Os(Ds());
	let c = Vr(Ub, { target: o });
	return () => {
		Gr(c), n.remove();
	};
}
var cx = {
	id: Gi,
	activate(e) {
		let t = e.ui.registerPage({
			id: ix,
			label: "Self-improvement",
			mount: (t) => ({ dispose: sx(e, t) })
		}), n = e.ui.registerNavigation({
			id: ix,
			label: "Self-improvement",
			page: { id: ix },
			icon: "fileText"
		});
		return () => {
			n(), t();
		};
	}
};
//#endregion
export { ix as PAGE_ID, cx as default, sx as mountConsole };
