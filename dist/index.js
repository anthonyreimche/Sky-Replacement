//#region src/params.ts
var e = "sky-replacement", t = `${e}.sky`, n = [
	"amount",
	"exposure",
	"posX",
	"posY",
	"scale",
	"flip",
	"edge",
	"feather",
	"horizonBlend",
	"relightBrightness",
	"relightColour",
	"reflection",
	"ripple"
], r = [
	"geo",
	"oldSky",
	"newSky"
], i = "mask", a = "strokes", o = (e) => `${t}.${e}`, s = {
	...Object.fromEntries(n.map((e) => [e, o(e)])),
	...Object.fromEntries(r.map((e) => [e, o(e)])),
	view: o("view"),
	sky: o("sky"),
	strokes: o(a)
}, c = {
	amount: 0,
	exposure: 0,
	posX: 0,
	posY: 0,
	scale: 100,
	flip: 0,
	edge: 0,
	feather: 50,
	horizonBlend: 20,
	relightBrightness: 50,
	relightColour: 50,
	reflection: 60,
	ripple: 20
}, l = {
	amount: {
		min: 0,
		max: 100,
		step: 1
	},
	exposure: {
		min: -3,
		max: 3,
		step: .05
	},
	posX: {
		min: -100,
		max: 100,
		step: 1
	},
	posY: {
		min: 0,
		max: 100,
		step: 1
	},
	scale: {
		min: 100,
		max: 300,
		step: 1
	},
	flip: {
		min: 0,
		max: 1,
		step: 1
	},
	edge: {
		min: -100,
		max: 100,
		step: 1
	},
	feather: {
		min: 0,
		max: 100,
		step: 1
	},
	horizonBlend: {
		min: 0,
		max: 100,
		step: 1
	},
	relightBrightness: {
		min: 0,
		max: 100,
		step: 1
	},
	relightColour: {
		min: 0,
		max: 100,
		step: 1
	},
	reflection: {
		min: 0,
		max: 100,
		step: 1
	},
	ripple: {
		min: 0,
		max: 100,
		step: 1
	}
}, u = {
	amount: "Amount",
	exposure: "Sky exposure",
	posX: "Horizontal",
	posY: "Vertical",
	scale: "Scale",
	flip: "Flip",
	edge: "Edge",
	feather: "Feather",
	horizonBlend: "Horizon blend",
	relightBrightness: "Relight brightness",
	relightColour: "Relight colour",
	reflection: "Reflection",
	ripple: "Ripple blur"
}, d = (e) => typeof e == "number" && Number.isFinite(e);
function f(e) {
	let t = { ...c };
	for (let r of n) {
		let n = e[s[r]];
		d(n) && (t[r] = Math.min(l[r].max, Math.max(l[r].min, n)));
	}
	return t.flip = +(t.flip >= .5), t;
}
function p(e) {
	let t = e?.[s.sky];
	return typeof t == "string" && /^[0-9a-f]{16,64}$/.test(t) ? t : null;
}
function m(e, t) {
	let n = e[s[t]];
	return !Array.isArray(n) || n.length !== 4 || !n.every(d) || n[3] !== 1 ? null : n;
}
function h() {
	return Object.fromEntries(Object.values(s).map((e) => [e, void 0]));
}
//#endregion
//#region src/rt.ts
var g, _;
function v(e) {
	_ = e, g = e.react;
}
//#endregion
//#region src/store.ts
var y = () => ({
	busy: null,
	error: null,
	hasModel: null,
	tool: "none",
	brushSize: _.develop.brush.defaults.size,
	brushFeather: _.develop.brush.defaults.feather,
	brushAmount: 1,
	brushPreview: !1,
	showMask: !1
}), b = null;
function x() {
	return b ??= _.stores.create()(y), b;
}
function S() {
	b = null;
}
function ee(e) {
	switch (e) {
		case "download": return "Downloading the sky model";
		case "detect": return "Finding the sky";
		case "import": return "Adding skies";
		default: return null;
	}
}
var te = {
	addSky: "Add sky",
	removeSky: "Remove sky",
	addWater: "Add water",
	removeWater: "Remove water"
}, C = null, w = null;
function T(e, t) {
	C = e, w = t;
}
function E() {
	C = null, w = null;
}
function D() {
	if (!C) throw Error("Sky Replacement isn't running.");
	return C;
}
function ne() {
	return C;
}
var O = (e) => e instanceof Error ? e.message : String(e);
async function k(e, t) {
	let n = x();
	if (!n.getState().busy) {
		n.setState({
			error: null,
			busy: e
		});
		try {
			await t();
		} catch (e) {
			n.setState({ error: O(e) });
		} finally {
			n.setState({ busy: null });
		}
	}
}
async function re() {
	x().setState({ hasModel: await D().hasModel() });
}
async function ie() {
	await D().hasModel() || (x().setState({ busy: "download" }), await D().downloadModel(), x().setState({
		hasModel: !0,
		busy: "detect"
	}));
}
function ae() {
	return k("detect", async () => {
		await ie(), await D().detectOpen();
	});
}
function oe(e, t) {
	return k("detect", async () => {
		D().openMask() || await ie(), await D().chooseSky(e, `Sky Replacement: ${t}`);
	});
}
function se() {
	return k("detect", () => D().removeSky());
}
function ce(e) {
	return k("import", async () => {
		let t = [];
		for (let n of e) try {
			await D().library.add(n);
		} catch (e) {
			t.push(O(e));
		}
		if (t.length > 0) throw Error(t.join(" "));
	});
}
var le = {
	size: "brushSize",
	feather: "brushFeather",
	opacity: "brushAmount"
};
function A(e, t) {
	let n = x().getState();
	if (n.tool === "none") return !1;
	let r = _.develop.brush.step(e, {
		size: n.brushSize,
		feather: n.brushFeather,
		opacity: n.brushAmount
	}), i = r && r.key !== "flow" ? le[r.key] : null;
	return !r || !i ? !1 : (t && x().setState({ [i]: r.value }), !0);
}
function ue(e) {
	x().setState({ tool: e }), e === "none" || !w ? _.develop.setCanvasTool(null) : _.develop.setCanvasTool({
		overlay: w,
		zoomable: !0,
		onEscape: () => x().setState({ tool: "none" }),
		onAction: (e) => A(e, !0),
		wants: (e) => A(e, !1)
	});
}
function de(e) {
	x().setState({ showMask: e }), _.develop.setViewValues(e ? { [s.view]: 1 } : null);
}
function j(e, t) {
	let n = x().getState();
	return {
		target: e === "addSky" || e === "removeSky" ? "sky" : "water",
		dir: e === "addSky" || e === "addWater" ? 1 : -1,
		amount: n.brushAmount,
		feather: n.brushFeather,
		dabs: t
	};
}
var M = (e) => `Sky Replacement: ${te[e]}`;
function N(e) {
	D().paint(e).catch((e) => x().setState({ error: O(e) }));
}
async function P(e, t) {
	try {
		await D().paint(e, t);
	} catch (e) {
		x().setState({ error: O(e) });
	}
}
function fe() {
	return _.stores.useDevelopStore.getState().paramBag[s.strokes];
}
//#endregion
//#region src/placement.ts
var pe = (e, t) => {
	let n = [...e].sort((e, t) => e - t);
	return n[Math.floor(t * (n.length - 1))];
};
function me(e) {
	let { width: t, height: n, sky: r } = e, i = [];
	for (let e = 0; e < t; e++) for (let a = n - 1; a >= 0; a--) if (r[a * t + e] >= .5) {
		i.push((a + 1) / n);
		break;
	}
	return i.length === 0 ? null : pe(i, .99);
}
var he = .02;
function ge(e, t) {
	let { width: n, height: r, water: i } = e, a = Math.min(r - 1, Math.max(0, Math.round(t * r))), o = [];
	for (let e = 0; e < n; e++) for (let t = a; t < r; t++) if (i[t * n + e] >= .5) {
		o.push(t / r);
		break;
	}
	return o.length < Math.max(1, he * n) ? t : Math.max(t, pe(o, .5));
}
function _e(e) {
	let t = Math.max(e.aspect / e.skyAspect, e.horizon, .001) * e.scale / 100, n = t * e.skyAspect, r = e.aspect / 2 + e.posX / 100 * Math.max(n - e.aspect, 0) / 2, i = e.horizon + e.posY / 100 * Math.max(t - e.horizon, 0);
	return {
		left: r - n / 2,
		top: i - t,
		width: n,
		height: t
	};
}
var ve = (e) => Math.min(1, Math.max(0, e));
function ye(e, t, n, r, i) {
	let a = ve((e * r - n.left) / n.width);
	return [i ? 1 - a : a, ve((t - n.top) / n.height)];
}
//#endregion
//#region src/library/texture.ts
var be = [
	255,
	0,
	255,
	128
];
function xe(e) {
	let { width: t, height: n } = e, r = new Uint8Array(4 * t * (n + 1));
	for (let e = 0; e < t; e++) r.set(be, 4 * e);
	for (let i = 0; i < t * n; i++) r[4 * (t + i)] = e.data[4 * i], r[4 * (t + i) + 1] = e.data[4 * i + 1], r[4 * (t + i) + 2] = e.data[4 * i + 2], r[4 * (t + i) + 3] = 255;
	return {
		data: r,
		width: t,
		height: n + 1,
		format: "rgba8",
		version: 1
	};
}
//#endregion
//#region src/look.ts
function F(e) {
	return e <= .04045 ? e / 12.92 : ((e + .055) / 1.055) ** 2.4;
}
var Se = .45, Ce = .02, we = .48, Te = .3, Ee = .5, De = 1 / 16, Oe = .03, ke = 256;
function Ae(e, t) {
	let n = Math.max(1, Math.round(Math.max(e.width, e.height) / ke));
	for (let r = 0; r < e.height; r += n) for (let i = 0; i < e.width; i += n) {
		let n = e.sky[r * e.width + i];
		n >= .5 && t((i + .5) / e.width, (r + .5) / e.height, n);
	}
}
function je(e, t) {
	let n = [
		0,
		0,
		0
	], r = 0;
	return Ae(e, (e, i, a) => {
		let o = t(e, i);
		for (let e = 0; e < 3; e++) n[e] += a * o[e];
		r += a;
	}), r > 0 ? [
		n[0] / r,
		n[1] / r,
		n[2] / r
	] : null;
}
function Me(e, t) {
	return je(t, (t, n) => {
		let r = Math.min(e.width - 1, Math.floor(t * e.width)), i = 4 * (Math.min(e.height - 1, Math.floor(n * e.height)) * e.width + r);
		return [
			e.data[i],
			e.data[i + 1],
			e.data[i + 2]
		];
	});
}
function Ne(e, t, n) {
	let r = _e(n);
	return je(t, (t, i) => {
		let [a, o] = ye(t, i, r, n.aspect, n.flip), s = Math.min(e.width - 1, Math.floor(a * e.width)), c = 4 * (Math.min(e.height - 1, Math.floor(o * e.height)) * e.width + s);
		return [
			F(e.data[c] / 255),
			F(e.data[c + 1] / 255),
			F(e.data[c + 2] / 255)
		];
	});
}
//#endregion
//#region src/seg/seg-worker.ts?worker&inline
var Pe = "(function(){let e=[21,26,60,109,128];function t(e,t){let n=Math.min(1,1024/Math.max(e,t));return{width:Math.max(1,Math.round(e*n)),height:Math.max(1,Math.round(t*n))}}function n(t,n,r){let i=new Float32Array(r),a=new Float32Array(r);for(let o=0;o<r;o++){let s=-1/0;for(let e=0;e<n;e++)s=Math.max(s,t[e*r+o]);let c=0;for(let e=0;e<n;e++)c+=Math.exp(t[e*r+o]-s);i[o]=Math.exp(t[2*r+o]-s)/c;let l=0;for(let n of e)l+=Math.exp(t[n*r+o]-s);a[o]=Math.min(1,l/c)}return{sky:i,water:a}}function r(e,t,n,r,i){let a=new Float32Array(r*i),o=t/r,s=n/i;for(let c=0;c<i;c++){let i=Math.min(n-1,Math.max(0,(c+.5)*s-.5)),l=Math.floor(i),u=Math.min(n-1,l+1),d=i-l;for(let n=0;n<r;n++){let i=Math.min(t-1,Math.max(0,(n+.5)*o-.5)),s=Math.floor(i),f=Math.min(t-1,s+1),p=i-s,m=e[l*t+s]*(1-p)+e[l*t+f]*p,h=e[u*t+s]*(1-p)+e[u*t+f]*p;a[c*r+n]=m*(1-d)+h*d}}return a}function i(e,t,n,r){let i=new Float64Array((t+1)*(n+1));for(let r=0;r<n;r++){let n=0;for(let a=0;a<t;a++)n+=e[r*t+a],i[(r+1)*(t+1)+a+1]=i[r*(t+1)+a+1]+n}let a=new Float32Array(t*n);for(let e=0;e<n;e++){let o=Math.max(0,e-r),s=Math.min(n,e+r+1);for(let n=0;n<t;n++){let c=Math.max(0,n-r),l=Math.min(t,n+r+1),u=i[s*(t+1)+l]-i[o*(t+1)+l]-i[s*(t+1)+c]+i[o*(t+1)+c];a[e*t+n]=u/((l-c)*(s-o))}}return a}function a(e,t,n,r,a,o){let s=n*r,c=new Float32Array(s),l=new Float32Array(s);for(let n=0;n<s;n++)c[n]=e[n]*t[n],l[n]=e[n]*e[n];let u=i(e,n,r,a),d=i(t,n,r,a),f=i(c,n,r,a),p=i(l,n,r,a),m=new Float32Array(s),h=new Float32Array(s);for(let e=0;e<s;e++){let t=p[e]-u[e]*u[e],n=f[e]-u[e]*d[e];m[e]=n/(t+o),h[e]=d[e]-m[e]*u[e]}let g=i(m,n,r,a),_=i(h,n,r,a),v=new Float32Array(s);for(let t=0;t<s;t++)v[t]=g[t]*e[t]+_[t];return v}function o(e,t){let n=new Float32Array(t);for(let r=0;r<t;r++)n[r]=(.2126*e[4*r]+.7152*e[4*r+1]+.0722*e[4*r+2])/255;return n}function s(e,t,n,i){let{width:s,height:c}=i,l=o(i.data,s*c),u=e=>e.map(e=>Math.min(1,Math.max(0,e))),d=e=>u(a(l,r(e,t,n,s,c),s,c,6,4e-4));return{width:s,height:c,sky:d(e.sky),water:d(e.water)}}let c=[.485,.456,.406],l=[.229,.224,.225];function u(e,t,n){let i=262144,a=new Float32Array(3*i),o=new Float32Array(t*n);for(let s=0;s<3;s++){for(let r=0;r<t*n;r++)o[r]=e[4*r+s]/255;let u=r(o,t,n,512,512);for(let e=0;e<i;e++)a[s*i+e]=(u[e]-c[s])/l[s]}return a}function d(e,t,n,i,a){if(i===t&&a===n)return Uint8ClampedArray.from(e);let o=new Uint8ClampedArray(4*i*a),s=new Float32Array(t*n);for(let c=0;c<4;c++){for(let r=0;r<t*n;r++)s[r]=e[4*r+c];let l=r(s,t,n,i,a);for(let e=0;e<i*a;e++)o[4*e+c]=l[e]}return o}function f(e,r,i,a,o){let c=n(e,r,262144),l=t(a,o);return s(c,512,512,{data:d(i,a,o,l.width,l.height),...l})}let p=null,m=null,h=(e,t=[])=>postMessage(e,{transfer:t}),g=e=>e instanceof Error?e.message:String(e);async function _(e){p=await import(\n/* @vite-ignore */\ne.ortUrl),p.env.wasm.wasmPaths=e.wasmBase,p.env.wasm.proxy=!1,p.env.wasm.numThreads=e.threads,p.env.wasm.initTimeout=e.initTimeoutMs,m=await p.InferenceSession.create(new Uint8Array(e.model),{executionProviders:[`wasm`]})}async function v(e){if(!p||!m)throw Error(`the sky model isn't loaded`);let t=new p.Tensor(`float32`,u(e.rgba,e.width,e.height),[1,3,512,512]),n=(await m.run({[m.inputNames[0]]:t}))[m.outputNames[0]],r=n.dims[1],i=f(n.data,r,e.rgba,e.width,e.height);n.dispose(),h({kind:`mask`,id:e.id,width:i.width,height:i.height,sky:i.sky,water:i.water},[i.sky.buffer,i.water.buffer])}onmessage=e=>{let t=e.data;t.kind===`init`?_(t).then(()=>h({kind:`ready`}),e=>h({kind:`error`,message:g(e)})):v(t).catch(e=>h({kind:`error`,id:t.id,message:g(e)}))}})();\n//# sourceMappingURL=seg-worker-BL-BDMFO.js.map", Fe = typeof self < "u" && self.Blob && new Blob(["(self.URL || self.webkitURL).revokeObjectURL(self.location.href);", Pe], { type: "text/javascript;charset=utf-8" });
function Ie(e) {
	let t;
	try {
		if (t = Fe && (self.URL || self.webkitURL).createObjectURL(Fe), !t) throw "";
		let n = new Worker(t, { name: e?.name });
		return n.addEventListener("error", () => {
			(self.URL || self.webkitURL).revokeObjectURL(t);
		}), n;
	} catch {
		return new Worker("data:text/javascript;charset=utf-8," + encodeURIComponent(Pe), { name: e?.name });
	}
}
//#endregion
//#region src/seg/estimator.ts
function Le() {
	return typeof crossOriginIsolated > "u" || !crossOriginIsolated ? 1 : Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));
}
var Re = {
	initMs: 6e4,
	runMs: 18e4,
	idleMs: 6e4
}, I = (e) => Error(e), ze = class {
	options;
	worker = null;
	starting = null;
	queue = Promise.resolve();
	idle = null;
	next = 1;
	open;
	times;
	constructor(e) {
		this.options = e, this.open = e.open ?? (() => new Ie({ name: "Sky Replacement sky model" })), this.times = e.times ?? Re;
	}
	async startWith(e) {
		let t = await this.options.loadModel(), n = this.open(), r = _.assetUrl("dist/ort/ort.wasm.min.mjs"), i = {
			kind: "init",
			ortUrl: r,
			wasmBase: new URL(".", r).href,
			threads: e,
			initTimeoutMs: this.times.initMs,
			model: t
		};
		try {
			return await new Promise((e, r) => {
				let a = setTimeout(() => r(I("The sky model took too long to load.")), this.times.initMs + 5e3);
				n.onmessage = ({ data: t }) => {
					clearTimeout(a), t.kind === "ready" ? e() : r(I(`The sky model wouldn't load: ${t.kind === "error" ? t.message : "no answer"}`));
				}, n.onerror = (e) => {
					clearTimeout(a), r(I(`The sky model's worker stopped: ${e.message || "unknown error"}`));
				}, n.postMessage(i, [t]);
			}), n;
		} catch (e) {
			throw n.terminate(), e;
		}
	}
	ready() {
		if (this.worker) return Promise.resolve(this.worker);
		let e = this.options.threads ?? Le();
		return this.starting ??= this.startWith(e).catch((t) => e > 1 ? this.startWith(1) : Promise.reject(t)).then((e) => this.worker = e).finally(() => this.starting = null), this.starting;
	}
	run(e, t) {
		let n = this.next++, r = t.data.slice();
		return new Promise((i, a) => {
			let o = setTimeout(() => {
				this.stop(), a(I("The sky detection took too long and was stopped."));
			}, this.times.runMs);
			e.onmessage = ({ data: e }) => {
				e.kind !== "ready" && e.id === n && (clearTimeout(o), e.kind === "mask" ? i({
					width: e.width,
					height: e.height,
					sky: e.sky,
					water: e.water
				}) : a(I(`The sky detection failed: ${e.message}`)));
			}, e.onerror = (e) => {
				clearTimeout(o), this.stop(), a(I(`The sky model's worker stopped: ${e.message || "unknown error"}`));
			};
			let s = {
				kind: "run",
				id: n,
				rgba: r,
				width: t.width,
				height: t.height
			};
			e.postMessage(s, [r.buffer]);
		});
	}
	estimate(e) {
		let t = this.queue.then(async () => {
			this.idle && clearTimeout(this.idle);
			try {
				return await this.run(await this.ready(), e);
			} finally {
				this.idle = setTimeout(() => this.stop(), this.times.idleMs);
			}
		});
		return this.queue = t.catch(() => void 0), t;
	}
	stop() {
		this.worker?.terminate(), this.worker = null;
	}
	dispose() {
		this.idle && clearTimeout(this.idle), this.stop();
	}
}, Be = "sky-mask", Ve = 827149139, L = 16;
function He(e) {
	let t = 2166136261;
	for (let n = 0; n < e.length; n++) t ^= e.charCodeAt(n), t = Math.imul(t, 16777619);
	return t >>> 0;
}
var R = (e) => Math.round(Math.min(1, Math.max(0, e)) * 255);
function Ue(e, t) {
	let n = e.width * e.height, r = new Uint8Array(L + 2 * n), i = new DataView(r.buffer);
	i.setUint32(0, Ve, !0), i.setUint16(4, e.width, !0), i.setUint16(6, e.height, !0), i.setUint32(8, He(t), !0);
	for (let t = 0; t < n; t++) r[L + t] = R(e.sky[t]), r[L + n + t] = R(e.water[t]);
	return r;
}
function We(e, t) {
	if (!e || e.byteLength < L) return null;
	let n = new DataView(e.buffer, e.byteOffset, e.byteLength);
	if (n.getUint32(0, !0) !== Ve || n.getUint32(8, !0) !== He(t)) return null;
	let r = n.getUint16(4, !0), i = n.getUint16(6, !0), a = r * i;
	if (a === 0 || e.byteLength !== L + 2 * a) return null;
	let o = new Float32Array(a), s = new Float32Array(a);
	for (let t = 0; t < a; t++) o[t] = e[L + t] / 255, s[t] = e[L + a + t] / 255;
	return {
		width: r,
		height: i,
		sky: o,
		water: s
	};
}
function z(e, t) {
	let n = e.width * e.height, r = new Uint8Array(4 * n);
	for (let t = 0; t < n; t++) r[4 * t] = R(e.sky[t]), r[4 * t + 1] = R(e.water[t]), r[4 * t + 3] = 128;
	return {
		data: r,
		width: e.width,
		height: e.height,
		format: "rgba8",
		version: t
	};
}
//#endregion
//#region src/seg/model-file.ts
var B = {
	url: "https://huggingface.co/srom5/pp-mobileseg-base-ade20k-onnx/resolve/3d2263fef56e6e9ad46292c76df5bde354ff9261/pp-mobileseg-base.onnx",
	sha256: "7ce5e6dd5ca4496bab5b995dc14b6c5218d48f75c0abbb5c90093473614c033f",
	bytes: 24139151
}, Ge = 9e5;
async function V(e) {
	let t = (e instanceof Uint8Array ? e : new Uint8Array(e)).slice(), n = new Uint8Array(await crypto.subtle.digest("SHA-256", t));
	return Array.from(n, (e) => e.toString(16).padStart(2, "0")).join("");
}
async function Ke(e, t) {
	let n;
	try {
		n = await e.fetch(B.url, { timeoutMs: Ge });
	} catch (e) {
		throw Error(`The sky model couldn't be downloaded: ${e instanceof Error ? e.message : String(e)}`);
	}
	if (!n.ok) throw Error(`The sky model couldn't be downloaded (the server answered ${n.status}).`);
	let r = await n.arrayBuffer();
	if (await V(r) !== B.sha256) throw Error("The downloaded sky model isn't the expected file, so it wasn't used.");
	await t.putModel(B.sha256, r);
}
async function qe(e) {
	let t = await e.getModel(B.sha256);
	if (!t) throw Error("Sky Replacement's sky model isn't downloaded yet: choose Detect sky in its panel.");
	if (await V(t) !== B.sha256) throw await e.deleteModel(B.sha256), Error("Sky Replacement's kept sky model was damaged and has been removed: choose Detect sky to download it again.");
	return t;
}
//#endregion
//#region src/seg/strokes.ts
var H = (e) => typeof e == "number" && Number.isFinite(e), Je = (e) => Math.min(1, Math.max(0, e));
function U(e) {
	if (!Array.isArray(e)) return [];
	let t = [];
	for (let n of e) {
		if (typeof n != "object" || !n) continue;
		let { target: e, dir: r, amount: i, feather: a, dabs: o } = n;
		e !== "sky" && e !== "water" || r !== 1 && r !== -1 || !H(i) || !H(a) || Array.isArray(o) && o.length !== 0 && o.length % 3 == 0 && o.every(H) && t.push({
			target: e,
			dir: r,
			amount: Je(i),
			feather: Je(a),
			dabs: o
		});
	}
	return t;
}
function Ye(e, t) {
	if (e >= 1) return 0;
	let n = 1 - t;
	if (e <= n) return 1;
	let r = (e - n) / (1 - n);
	return 1 - r * r * (3 - 2 * r);
}
function Xe(e, t) {
	if (t.length === 0) return e;
	let { width: n, height: r } = e, i = {
		sky: Float32Array.from(e.sky),
		water: Float32Array.from(e.water)
	}, a = new Float32Array(n * r);
	for (let e of t) {
		a.fill(0);
		let t = n, o = r, s = -1, c = -1;
		for (let i = 0; i + 2 < e.dabs.length; i += 3) {
			let l = e.dabs[i] * n - .5, u = e.dabs[i + 1] * r - .5, d = Math.max(.5, e.dabs[i + 2] * r), f = Math.max(0, Math.floor(l - d)), p = Math.min(n - 1, Math.ceil(l + d)), m = Math.max(0, Math.floor(u - d)), h = Math.min(r - 1, Math.ceil(u + d));
			t = Math.min(t, f), o = Math.min(o, m), s = Math.max(s, p), c = Math.max(c, h);
			for (let t = m; t <= h; t++) for (let r = f; r <= p; r++) {
				let i = Ye(Math.hypot(r - l, t - u) / d, e.feather), o = t * n + r;
				i > a[o] && (a[o] = i);
			}
		}
		let l = i[e.target];
		for (let r = o; r <= c; r++) for (let i = t; i <= s; i++) {
			let t = r * n + i, o = a[t] * e.amount;
			o <= 0 || (l[t] = e.dir > 0 ? l[t] + (1 - l[t]) * o : l[t] * (1 - o));
		}
	}
	return {
		width: n,
		height: r,
		...i
	};
}
var W = (e) => Math.round(e * 1e5) / 1e5;
//#endregion
//#region src/controller.ts
function G(e) {
	return `${e.copyOf ?? e.id}|${e.relPath}|${e.fileSize}|${e.rotation ?? 0}`;
}
var Ze = "Sky Replacement hasn't found this photo's sky yet: open it in Develop to detect it.", Qe = (e) => `This photo's sky (${e.slice(0, 8)}) isn't in your Sky Replacement library on this computer: choose another sky, or add the same image again.`, $e = 6, et = 256, tt = 1e-6, nt = class extends Error {
	constructor() {
		super("The photo is still loading.");
	}
}, rt = (e, t) => e === null || t === null ? e === t : e.every((e, n) => Math.abs(e - t[n]) <= tt), it = class {
	host;
	models;
	library;
	makeEstimator;
	bases = /* @__PURE__ */ new Map();
	making = /* @__PURE__ */ new Map();
	kept = /* @__PURE__ */ new Set();
	listeners = /* @__PURE__ */ new Set();
	errorListeners = /* @__PURE__ */ new Set();
	skyPixels = /* @__PURE__ */ new Map();
	capture = null;
	estimator = null;
	shown = null;
	version = 0;
	syncing = null;
	syncAgain = !1;
	valuing = null;
	valueAgain = !1;
	constructor(e, t, n, r = (e) => new ze({ loadModel: e })) {
		this.host = e, this.models = t, this.library = n, this.makeEstimator = r, n.onChange(() => (this.skyPixels.clear(), this.changed()));
	}
	onChange(e) {
		return this.listeners.add(e), () => this.listeners.delete(e);
	}
	onError(e) {
		return this.errorListeners.add(e), () => this.errorListeners.delete(e);
	}
	changed() {
		for (let e of this.listeners) e();
	}
	report(e) {
		let t = e instanceof Error ? e.message : String(e);
		for (let e of this.errorListeners) e(t);
	}
	hasModel() {
		return this.models.hasModel(B.sha256).catch(() => !1);
	}
	downloadModel() {
		return Ke(this.host.network, this.models);
	}
	remember(e, t) {
		for (this.bases.delete(e), this.bases.set(e, t); this.bases.size > $e;) this.bases.delete(this.bases.keys().next().value);
	}
	base(e, t) {
		let n = G(e), r = this.bases.get(n);
		if (r) return this.remember(n, r), Promise.resolve(r);
		let i = this.making.get(n);
		if (i) return i;
		let a = this.make(e, t);
		return this.making.set(n, a), a.then((e) => {
			this.making.delete(n), e && this.remember(n, e);
		}, () => this.making.delete(n)), a;
	}
	async make(e, t) {
		let n = G(e);
		for (let t of e.copyOf ? [e.id, e.copyOf] : [e.id]) {
			let r = We(await this.host.photoData(Be, t).catch(() => null), n);
			if (r) return t === e.id && this.kept.add(`${e.id}|${n}`), r;
		}
		if (!t) return null;
		if (!await this.hasModel()) throw Error("Sky Replacement's sky model isn't downloaded yet: choose Detect sky in its panel.");
		return this.estimator ??= this.makeEstimator(() => qe(this.models)), this.estimator.estimate(t);
	}
	wantsSky(e) {
		return p(e) !== null && f(e ?? {}).amount >= .5;
	}
	provideMask = async (e, t) => {
		let n = this.host.photo(e);
		if (!n) return null;
		let r = e === this.host.openPhotoId(), i = r ? this.host.openBag() : await this.host.savedBag(e);
		if (r && this.shown?.photoId === e) return z(this.shown.mask, this.version);
		let a = await this.base(n, null);
		if (t.aborted) return null;
		if (!a) {
			if (this.wantsSky(i)) throw Error(Ze);
			return null;
		}
		return z(Xe(a, U(i?.[s.strokes])), 1);
	};
	skyAt(e, t) {
		let n = `${e}|${t ?? "full"}`, r = this.skyPixels.get(n);
		return r || (r = this.library.pixels(e, t).catch(() => null), this.skyPixels.set(n, r), t === void 0 && r.finally(() => this.skyPixels.delete(n))), r;
	}
	provideSky = async (e, t) => {
		let n = await this.skyAt(e);
		if (t.aborted) return null;
		if (!n) throw Error(Qe(e));
		return xe(n);
	};
	syncOpen() {
		return this.syncAgain = !0, this.syncing ||= (async () => {
			for (; this.syncAgain;) {
				this.syncAgain = !1;
				try {
					await this.syncOnce();
				} catch (e) {
					e instanceof nt || this.report(e);
				}
			}
			this.syncing = null;
		})(), this.syncing;
	}
	clearShown() {
		this.shown && (this.host.setMaskTexture(this.shown.photoId, null), this.shown = null, this.changed());
	}
	async syncOnce() {
		let e = this.host.openPhotoId();
		this.shown && this.shown.photoId !== e && this.clearShown();
		let t = e ? this.host.photo(e) : void 0;
		if (!t) return;
		let n = this.host.openBag(), r = this.wantsSky(n) && await this.hasModel(), i = r ? this.host.sourcePixels() : null;
		if (r && !i && !this.bases.has(G(t))) throw new nt();
		let a = await this.base(t, i);
		if (this.host.openPhotoId() !== t.id) return;
		if (!a) {
			this.clearShown();
			return;
		}
		let o = U(n[s.strokes]), c = `${G(t)}|${JSON.stringify(o)}`;
		if (this.keep(t, a), this.shown?.sig === c && this.shown.photoId === t.id) return;
		let l = Xe(a, o);
		this.shown = {
			photoId: t.id,
			sig: c,
			mask: l
		}, this.host.setMaskTexture(t.id, z(l, ++this.version)), this.changed();
	}
	keep(e, t) {
		let n = G(e), r = `${e.id}|${n}`;
		this.kept.has(r) || (this.host.putOpenPhotoData(Be, Ue(t, n)), this.kept.add(r));
	}
	openPhoto() {
		let e = this.host.openPhotoId(), t = e ? this.host.photo(e) : void 0;
		if (!t) throw Error("Open a photo in Develop first.");
		return t;
	}
	async detectOpen() {
		await this.detect(this.openPhoto()), await this.refreshValues();
	}
	async detect(e) {
		let t = this.host.sourcePixels();
		if (!t) throw Error("The photo is still loading: try again in a moment.");
		await this.base(e, t), await this.syncOpen();
	}
	openMask() {
		return this.shown && this.shown.photoId === this.host.openPhotoId() ? this.shown.mask : null;
	}
	async chooseSky(e, t) {
		let n = this.openPhoto();
		if (this.openMask() || await this.detect(n), this.host.openPhotoId() !== n.id) return;
		let r = { [s.sky]: e };
		f(this.host.openBag()).amount < .5 && (r[s.amount] = 100), this.host.setBag(r), await this.host.commit(t), await this.refreshValues();
	}
	async removeSky() {
		this.openPhoto(), this.host.setBag({
			[s.sky]: void 0,
			[s.amount]: void 0
		}), await this.host.commit("Sky Replacement: no sky");
	}
	async paint(e, t) {
		this.openPhoto(), this.host.setBag({ [s.strokes]: e.length > 0 ? e : void 0 }), await this.syncOpen(), t && (await this.host.commit(t), await this.refreshValues());
	}
	refreshValues() {
		return this.valueAgain = !0, this.valuing ||= (async () => {
			for (; this.valueAgain;) {
				this.valueAgain = !1;
				try {
					await this.syncOpen(), await this.valuesOnce();
				} catch (e) {
					this.report(e);
				}
			}
			this.valuing = null;
		})(), this.valuing;
	}
	async oldSkyOf(e, t) {
		let n = await this.host.maskInputKey() ?? "";
		if (this.capture?.photoId !== e || this.capture.key !== n) {
			let t = await this.host.captureMask();
			if (!t || this.host.openPhotoId() !== e) return null;
			this.capture = {
				photoId: e,
				key: n,
				frame: t
			};
		}
		let r = Me(this.capture.frame, t);
		return r ? [...r, 1] : null;
	}
	async valuesOnce() {
		let e = this.host.openPhotoId(), t = this.openMask();
		if (!e || !t) return;
		let n = this.host.openBag(), r = me(t), i = t.width / t.height, a = r === null ? null : [
			i,
			r,
			ge(t, r),
			1
		], o = p(n), c = f(n), l = null;
		if (o && r !== null) {
			let e = await this.skyAt(o, et), n = await this.library.get(o), a = e && n ? Ne(e, t, {
				aspect: i,
				horizon: r,
				skyAspect: n.width / n.height,
				scale: c.scale,
				posX: c.posX,
				posY: c.posY,
				flip: c.flip > .5
			}) : null;
			l = a ? [...a, 1] : null;
		}
		let u = await this.oldSkyOf(e, t);
		if (this.host.openPhotoId() !== e) return;
		let d = this.host.openBag(), h = {}, g = (e, t) => {
			rt(m(d, e), t) || (h[s[e]] = t ?? void 0);
		};
		g("geo", a), g("oldSky", u), g("newSky", l), Object.keys(h).length !== 0 && (this.host.setBag(h), await this.host.commit("Sky Replacement: sky colours"));
	}
	dispose() {
		this.shown && this.host.setMaskTexture(this.shown.photoId, null), this.estimator?.dispose(), this.estimator = null, this.listeners.clear(), this.errorListeners.clear(), this.bases.clear(), this.skyPixels.clear(), this.capture = null, this.shown = null;
	}
}, at = (e, t, n) => {
	let r = Math.min(1, n / Math.max(e, t));
	return {
		width: Math.max(1, Math.round(e * r)),
		height: Math.max(1, Math.round(t * r))
	};
};
async function K(e, t) {
	let n = at(e.width, e.height, t), r = new OffscreenCanvas(n.width, n.height), i = r.getContext("2d");
	if (!i) throw Error("the window couldn't draw it");
	return i.imageSmoothingQuality = "high", i.drawImage(e, 0, 0, n.width, n.height), r;
}
var ot = {
	async prepare(e, t, n) {
		let r = await createImageBitmap(e, {
			imageOrientation: "from-image",
			colorSpaceConversion: "default"
		});
		try {
			let e = await K(r, t), i = await K(r, n);
			return {
				image: await e.convertToBlob({
					type: "image/jpeg",
					quality: .92
				}),
				thumb: await i.convertToBlob({
					type: "image/jpeg",
					quality: .85
				}),
				width: e.width,
				height: e.height
			};
		} finally {
			r.close();
		}
	},
	async pixels(e, t) {
		let n = await createImageBitmap(e);
		try {
			let e = await K(n, t ?? Math.max(n.width, n.height)), r = e.getContext("2d");
			if (!r) throw Error("the window couldn't read the sky");
			return {
				data: r.getImageData(0, 0, e.width, e.height).data,
				width: e.width,
				height: e.height
			};
		} finally {
			n.close();
		}
	}
}, st = 4096;
async function ct(e) {
	return (await V(new Uint8Array(await e.arrayBuffer()))).slice(0, 32);
}
var lt = (e) => (e instanceof File ? e.name.replace(/\.[^.]+$/, "").trim() : "") || "Sky", ut = class {
	store;
	codec;
	now;
	listeners = /* @__PURE__ */ new Set();
	constructor(e, t, n = Date.now) {
		this.store = e, this.codec = t, this.now = n;
	}
	onChange(e) {
		return this.listeners.add(e), () => this.listeners.delete(e);
	}
	changed() {
		for (let e of this.listeners) e();
	}
	async list() {
		return (await this.store.all()).sort((e, t) => t.added - e.added);
	}
	get(e) {
		return this.store.get(e);
	}
	async add(e) {
		let t = await ct(e), n = await this.store.get(t);
		if (n) return n;
		let r;
		try {
			r = await this.codec.prepare(e, st, 192);
		} catch (t) {
			throw Error(`${lt(e)} couldn't be read as an image: ${t instanceof Error ? t.message : String(t)}`);
		}
		let i = {
			id: t,
			name: lt(e),
			...r,
			added: this.now()
		};
		return await this.store.put(t, i), this.changed(), i;
	}
	async rename(e, t) {
		let n = await this.store.get(e), r = t.trim();
		n && r && r !== n.name && (await this.store.put(e, {
			...n,
			name: r
		}), this.changed());
	}
	async remove(e) {
		await this.store.delete(e), this.changed();
	}
	async pixels(e, t) {
		let n = await this.store.get(e);
		return n ? this.codec.pixels(n.image, t) : null;
	}
};
//#endregion
//#region src/Overlay.tsx
function dt(e) {
	let { toImage: t, radiusToScreen: n } = _.develop.useDevelopOverlay(), r = x()(), i = g.useRef(null), [a, o] = g.useState(null), [s, c] = g.useState(null), l = r.tool;
	g.useEffect(() => _.develop.setCanvasCursor("crosshair", { priority: 20 }), []);
	let u = n ? n(r.brushSize) : 0, d = (e) => {
		if (!t) return null;
		let n = t(e.x, e.y);
		return [
			W(n.x),
			W(n.y),
			W(r.brushSize)
		];
	}, f = (e) => {
		if (e.button !== 0 || !i.current || l === "none") return;
		let t = _.develop.framePoint(i.current, e.clientX, e.clientY), n = d(t);
		if (!n) return;
		i.current.setPointerCapture(e.pointerId);
		let r = j(l, n), a = U(fe());
		o({
			stroke: r,
			before: a,
			last: t
		}), N([...a, r]);
	}, p = (e) => {
		if (!i.current) return;
		let t = _.develop.framePoint(i.current, e.clientX, e.clientY);
		if (c(t), !a || Math.hypot(t.x - a.last.x, t.y - a.last.y) < Math.max(2, u * .25)) return;
		let n = d(t);
		if (!n) return;
		let r = {
			...a.stroke,
			dabs: [...a.stroke.dabs, ...n]
		};
		o({
			...a,
			stroke: r,
			last: t
		}), N([...a.before, r]);
	}, m = () => {
		let e = a;
		o(null), e && l !== "none" && P([...e.before, e.stroke], M(l));
	};
	return /* @__PURE__ */ g.createElement("div", {
		ref: i,
		onPointerDown: f,
		onPointerMove: p,
		onPointerUp: m,
		onPointerCancel: m,
		onPointerLeave: () => c(null),
		style: {
			position: "absolute",
			inset: 0,
			touchAction: "none"
		}
	}, l !== "none" && /* @__PURE__ */ g.createElement(_.develop.BrushCursor, {
		at: r.brushPreview ? "centre" : s,
		size: r.brushSize,
		feather: r.brushFeather,
		erase: l === "removeSky" || l === "removeWater"
	}));
}
//#endregion
//#region src/Panel.tsx
var q = "Sky Replacement", J = {
	detect: "Find the sky and any water in the photo. The first time, this downloads the sky model (PP-MobileSeg, about 24 MB) and keeps it.",
	add: "Add sky photos to your library: JPEG, PNG, WebP or AVIF. They are kept on this computer.",
	noSky: "Take the new sky off this photo. Its settings and brush strokes are kept.",
	rename: "The sky's name in your library.",
	remove: "Remove this sky from your library. Photos that use it show their own sky until you choose another.",
	amount: "How much of the new sky, its relight and its reflection to lay over the photo.",
	exposure: "Brighten or darken the new sky, in stops. The relight follows it.",
	scale: "Enlarge the sky about the horizon.",
	posX: "Move the sky left or right, as far as it overhangs the frame.",
	posY: "Lower the sky behind the horizon, as far as it reaches above the frame.",
	flip: "Mirror the sky left to right.",
	edge: "Grow (right) or shrink (left) the sky's edge.",
	feather: "How softly the new sky's edge blends into the photo.",
	horizonBlend: "Fade the new sky into the photo's own just above the horizon, keeping the haze there.",
	relightBrightness: "Brighten or darken the rest of the photo toward the new sky's brightness.",
	relightColour: "Tint the rest of the photo toward the new sky's colour.",
	reflection: "Show the new sky in water, where the water reflects the sky.",
	ripple: "Soften the reflection up and down, as moving water does.",
	showMask: "Show the sky (blue) and the water (green) over the photo.",
	clear: "Remove all brush strokes on the mask.",
	addSky: "Paint where the photo shows sky that wasn't found.",
	removeSky: "Paint where something was taken for sky that isn't.",
	addWater: "Paint water, wet sand or puddles that should reflect the new sky.",
	removeWater: "Paint where something was taken for water that isn't.",
	size: "The brush's size.",
	brushFeather: "How softly the brush's edge fades.",
	strength: "How far one stroke moves the mask."
};
function Y(e) {
	return /* @__PURE__ */ g.createElement("div", { title: e.title }, e.children);
}
var ft = () => x().setState({ brushPreview: !1 });
function pt(e) {
	let [t, n] = g.useState(null);
	return g.useEffect(() => {
		if (!e) return;
		let t = !0, r = [], i = async () => {
			let i = await e.library.list();
			if (!t) return;
			for (let e of r) URL.revokeObjectURL(e);
			let a = i.map((e) => ({
				sky: e,
				url: URL.createObjectURL(e.thumb)
			}));
			r = a.map((e) => e.url), n(a);
		};
		i();
		let a = e.onChange(() => void i());
		return () => {
			t = !1, a();
			for (let e of r) URL.revokeObjectURL(e);
		};
	}, [e]), t;
}
function mt(e) {
	let [t, n] = g.useState(0);
	return g.useEffect(() => e?.onChange(() => n((e) => e + 1)), [e]), t;
}
function ht() {
	let { Slider: e } = _.components, { Button: t, ProgressBar: n, Row: r, Section: i, Stack: a, TextInput: o, Toggle: d, tokens: m } = _.ui, h = _.develop.brush.defaults, v = _.develop.useParamScope(), y = v.getParams(), b = f(y), S = p(y), C = x()(), w = _.develop.useCanvasToolHeld() ? C.tool : "none", T = ne();
	mt(T);
	let E = pt(T), D = E ?? [], O = g.useRef(null), [k, re] = g.useState(null);
	if (!T) return null;
	let ie = T.openMask() !== null, le = U(y[s.strokes]), A = D.find((e) => e.sky.id === S)?.sky ?? null, j = !!C.busy, M = (t) => /* @__PURE__ */ g.createElement(Y, {
		key: t,
		title: J[t]
	}, /* @__PURE__ */ g.createElement(e, {
		label: u[t],
		value: b[t],
		min: l[t].min,
		max: l[t].max,
		step: l[t].step,
		defaultValue: c[t],
		onChange: (e) => v.setParams({ [s[t]]: e }),
		onCommit: () => v.commit(`${q}: ${u[t]}`)
	})), N = (e) => /* @__PURE__ */ g.createElement(t, {
		key: e,
		variant: "secondary",
		size: "sm",
		active: w === e,
		title: J[e],
		onClick: () => ue(w === e ? "none" : e)
	}, te[e]), P = /* @__PURE__ */ g.createElement(g.Fragment, null, ee(C.busy) && /* @__PURE__ */ g.createElement(a, { gap: 4 }, /* @__PURE__ */ g.createElement("span", { style: {
		color: m.textSecondary,
		fontSize: 11
	} }, ee(C.busy)), /* @__PURE__ */ g.createElement(n, { indeterminate: !0 })), C.error && /* @__PURE__ */ g.createElement(r, {
		gap: 6,
		align: "flex-start"
	}, /* @__PURE__ */ g.createElement("span", { style: {
		color: m.textSecondary,
		fontSize: 11,
		flex: 1
	} }, C.error), /* @__PURE__ */ g.createElement(t, {
		variant: "ghost",
		size: "sm",
		"aria-label": "Dismiss",
		onClick: () => x().setState({ error: null })
	}, "✕")), S && E && !A && /* @__PURE__ */ g.createElement("span", { style: {
		color: m.textSecondary,
		fontSize: 11
	} }, "This photo's sky isn't in your library on this computer.")), fe = /* @__PURE__ */ g.createElement(i, {
		title: "Skies",
		right: /* @__PURE__ */ g.createElement(t, {
			variant: "ghost",
			size: "sm",
			title: J.add,
			disabled: j,
			onClick: () => O.current?.click()
		}, "Add skies…")
	}, /* @__PURE__ */ g.createElement("input", {
		ref: O,
		type: "file",
		accept: "image/jpeg,image/png,image/webp,image/avif",
		multiple: !0,
		hidden: !0,
		"aria-label": "Add skies",
		onChange: (e) => {
			let t = [...e.currentTarget.files ?? []];
			e.currentTarget.value = "", t.length > 0 && ce(t);
		}
	}), /* @__PURE__ */ g.createElement("div", {
		role: "listbox",
		"aria-label": "Skies",
		style: {
			display: "grid",
			gridTemplateColumns: "repeat(3, 1fr)",
			gap: 4
		}
	}, D.map(({ sky: e, url: t }) => /* @__PURE__ */ g.createElement("button", {
		key: e.id,
		role: "option",
		"aria-selected": e.id === S,
		title: e.name,
		disabled: j,
		onClick: () => void oe(e.id, e.name),
		style: {
			padding: 0,
			aspectRatio: "3 / 2",
			background: `center / cover no-repeat url("${t}")`,
			border: `2px solid ${e.id === S ? m.accent : "transparent"}`,
			borderRadius: 3,
			cursor: "pointer"
		}
	}))), A && /* @__PURE__ */ g.createElement(r, {
		gap: 6,
		style: { marginTop: 6 }
	}, /* @__PURE__ */ g.createElement("div", {
		title: J.rename,
		style: { flex: 1 }
	}, /* @__PURE__ */ g.createElement(o, {
		"aria-label": "Sky name",
		value: k ?? A.name,
		onChange: re,
		onBlur: () => {
			k !== null && T.library.rename(A.id, k), re(null);
		},
		onKeyDown: (e) => e.key === "Enter" && e.currentTarget.blur()
	})), /* @__PURE__ */ g.createElement(t, {
		variant: "ghost",
		size: "sm",
		title: J.remove,
		onClick: () => void T.library.remove(A.id)
	}, "Remove")));
	return !ie && !S ? /* @__PURE__ */ g.createElement(a, {
		gap: 8,
		style: { padding: 8 }
	}, /* @__PURE__ */ g.createElement(r, { gap: 6 }, /* @__PURE__ */ g.createElement(t, {
		variant: "primary",
		size: "sm",
		title: J.detect,
		disabled: j,
		onClick: () => void ae()
	}, "Detect sky")), fe, P) : /* @__PURE__ */ g.createElement(a, {
		gap: 8,
		style: { padding: 8 }
	}, fe, S && /* @__PURE__ */ g.createElement(g.Fragment, null, M("amount"), /* @__PURE__ */ g.createElement(i, {
		title: "Sky",
		right: /* @__PURE__ */ g.createElement(t, {
			variant: "ghost",
			size: "sm",
			title: J.noSky,
			disabled: j,
			onClick: () => void se()
		}, "No sky")
	}, /* @__PURE__ */ g.createElement(a, { gap: 6 }, M("exposure"), M("scale"), M("posX"), M("posY"), /* @__PURE__ */ g.createElement("div", { title: J.flip }, /* @__PURE__ */ g.createElement(d, {
		label: "Flip",
		checked: b.flip > .5,
		onChange: (e) => {
			v.setParams({ [s.flip]: +!!e }), v.commit(`${q}: Flip`);
		}
	}))))), /* @__PURE__ */ g.createElement(i, {
		title: "Edge",
		right: le.length > 0 ? /* @__PURE__ */ g.createElement(t, {
			variant: "ghost",
			size: "sm",
			title: J.clear,
			onClick: () => void T.paint([], `${q}: Clear strokes`)
		}, "Clear") : null
	}, /* @__PURE__ */ g.createElement(a, { gap: 6 }, M("edge"), M("feather"), M("horizonBlend"), /* @__PURE__ */ g.createElement(r, {
		gap: 6,
		style: { flexWrap: "wrap" }
	}, N("addSky"), N("removeSky"), N("addWater"), N("removeWater")), w !== "none" && /* @__PURE__ */ g.createElement(g.Fragment, null, /* @__PURE__ */ g.createElement(Y, { title: J.size }, /* @__PURE__ */ g.createElement(e, {
		label: "Size",
		value: Math.round(C.brushSize * 100),
		min: 1,
		max: 50,
		step: 1,
		defaultValue: Math.round(h.size * 100),
		onChange: (e) => x().setState({
			brushSize: e / 100,
			brushPreview: !0
		}),
		onCommit: ft
	})), /* @__PURE__ */ g.createElement(Y, { title: J.brushFeather }, /* @__PURE__ */ g.createElement(e, {
		label: "Feather",
		value: Math.round(C.brushFeather * 100),
		min: 0,
		max: 100,
		step: 1,
		defaultValue: Math.round(h.feather * 100),
		onChange: (e) => x().setState({
			brushFeather: e / 100,
			brushPreview: !0
		}),
		onCommit: ft
	})), /* @__PURE__ */ g.createElement(Y, { title: J.strength }, /* @__PURE__ */ g.createElement(e, {
		label: "Strength",
		value: Math.round(C.brushAmount * 100),
		min: 1,
		max: 100,
		step: 1,
		defaultValue: 100,
		onChange: (e) => x().setState({ brushAmount: e / 100 })
	}))), /* @__PURE__ */ g.createElement("div", { title: J.showMask }, /* @__PURE__ */ g.createElement(d, {
		label: "Show mask",
		checked: C.showMask,
		onChange: de
	})))), S && /* @__PURE__ */ g.createElement(g.Fragment, null, /* @__PURE__ */ g.createElement(i, { title: "Relight" }, /* @__PURE__ */ g.createElement(a, { gap: 6 }, M("relightBrightness"), M("relightColour"))), /* @__PURE__ */ g.createElement(i, { title: "Reflection" }, /* @__PURE__ */ g.createElement(a, { gap: 6 }, M("reflection"), M("ripple")))), P);
}
//#endregion
//#region src/seg/store.ts
var gt = "sky-replacement", _t = "models", vt = "skies";
function X(e) {
	return new Promise((t, n) => {
		e.onsuccess = () => t(e.result), e.onerror = () => n(e.error ?? /* @__PURE__ */ Error("IndexedDB request failed"));
	});
}
var yt = null;
function bt(e) {
	return yt ??= new Promise((t, n) => {
		let r = e.open(gt, 1);
		r.onupgradeneeded = () => {
			r.result.createObjectStore(_t), r.result.createObjectStore(vt);
		}, r.onsuccess = () => t(r.result), r.onerror = () => {
			yt = null, n(r.error ?? /* @__PURE__ */ Error("IndexedDB wouldn't open"));
		};
	});
}
function xt(e, t = indexedDB) {
	let n = async (n) => (await bt(t)).transaction(e, n).objectStore(e);
	return {
		get: async (e) => await X((await n("readonly")).get(e)) ?? null,
		put: async (e, t) => void await X((await n("readwrite")).put(t, e)),
		delete: async (e) => void await X((await n("readwrite")).delete(e)),
		all: async () => await X((await n("readonly")).getAll())
	};
}
function St() {
	let e = /* @__PURE__ */ new Map();
	return {
		get: async (t) => e.get(t) ?? null,
		put: async (t, n) => void e.set(t, n),
		delete: async (t) => void e.delete(t),
		all: async () => [...e.values()]
	};
}
function Ct(e) {
	return {
		hasModel: async (t) => await e.get(t) !== null,
		getModel: async (t) => {
			let n = await e.get(t);
			return n instanceof ArrayBuffer ? n : null;
		},
		putModel: (t, n) => e.put(t, n),
		deleteModel: (t) => e.delete(t)
	};
}
//#endregion
//#region src/glsl.ts
var Z = (e) => {
	let t = e.toPrecision(9);
	return /[.e]/.test(t) ? t : `${t}.0`;
}, wt = `
float srLuma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 srLin(vec3 s) {
  return mix(s / 12.92, pow((s + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), s));
}
bool srMaskOk() {
  float a = texelFetch(mask, ivec2(0), 0).a;
  return a > 0.3 && a < 0.7;
}
bool srSkyOk() {
  vec4 t = texelFetch(sky, ivec2(0), 0);
  return t.a > 0.3 && t.a < 0.7 && t.r > 0.9 && t.g < 0.1;
}
float srEdge(float m, float edgeV, float featherV) {
  float t = 0.5 - ${Z(Se)} * edgeV / 100.0;
  float w = ${Z(Ce)} + ${Z(we)} * featherV / 100.0;
  return smoothstep(t - w, t + w, m);
}
float srFade(float v, float hz, float blend) {
  float band = ${Z(Te)} * hz * blend / 100.0;
  return band <= 1e-6 ? 1.0 : 1.0 - smoothstep(hz - band, hz, v);
}
vec4 srRect(float aspect, float hz, float scaleV, float posXV, float posYV) {
  ivec2 ts = textureSize(sky, 0);
  float skyAspect = float(ts.x) / float(max(ts.y - 1, 1));
  float h = max(max(aspect / skyAspect, hz), 1e-3) * scaleV / 100.0;
  float w = h * skyAspect;
  float cx = 0.5 * aspect + posXV / 100.0 * max(w - aspect, 0.0) * 0.5;
  float bottom = hz + posYV / 100.0 * max(h - hz, 0.0);
  return vec4(cx - 0.5 * w, bottom - h, w, h);
}
vec3 srSkyAt(vec2 uv, vec4 r, float aspect, float flipV) {
  float su = clamp((uv.x * aspect - r.x) / r.z, 0.0, 1.0);
  if (flipV > 0.5) su = 1.0 - su;
  float sv = clamp((uv.y - r.y) / r.w, 0.0, 1.0);
  float hh = float(textureSize(sky, 0).y);
  float tv = clamp((1.0 + sv * (hh - 1.0)) / hh, 1.5 / hh, 1.0 - 0.5 / hh);
  return srLin(textureLod(sky, vec2(su, tv), 0.0).rgb);
}
vec3 srRelight(vec3 oldS, vec3 newS, float ev, float rb, float rc, float a) {
  float lo = max(srLuma(oldS), 1e-6);
  float lnRaw = max(srLuma(newS), 1e-6);
  float stops = clamp(log2(lnRaw * exp2(ev) / lo), ${Z(-4)}, ${Z(4)});
  float gB = exp2(stops * ${Z(Ee)} * rb * a / 100.0);
  float k = ${Z(Ee)} * rc * a / 100.0;
  vec3 tint = pow((max(newS, vec3(1e-6)) / lnRaw) / (max(oldS, vec3(1e-6)) / lo), vec3(k));
  return gB * tint / max(srLuma(tint), 1e-6);
}
`, Tt = `precision highp int;
${wt}`, Et = `
vec4 srOut = vec4(1.0, 1.0, 1.0, 0.0);
vec2 srUv = vUv;
float srWl = geo.z;
if (geo.w > 0.5 && srUv.y > srWl && srMaskOk() && srSkyOk()) {
  float srWater = textureLod(mask, srUv, 0.0).g;
  if (srWater > 0.0) {
    vec4 srR = srRect(geo.x, geo.y, scale, posX, posY);
    float srSpan = ${Z(Oe)} * ripple / 100.0;
    vec2 srFrame = 1.0 / uTexel;
    vec3 srOld = vec3(0.0);
    vec3 srNew = vec3(0.0);
    float srSk = 0.0;
    float srSum = 0.0;
    for (int i = -3; i <= 3; i++) {
      float srMy = 2.0 * srWl - srUv.y + float(i) / ${Z(3)} * srSpan;
      float srWt = (1.0 - abs(float(i)) / ${Z(4)}) * step(0.0, srMy) * step(srMy, srWl);
      vec2 srM = vec2(srUv.x, clamp(srMy, 0.0, srWl));
      ivec2 srT = clamp(ivec2(srM * srFrame), ivec2(0), ivec2(srFrame) - 1);
      srOld += srWt * fetchInput(srT);
      srNew += srWt * srSkyAt(srM, srR, geo.x, flip);
      srSk += srWt * srEdge(textureLod(mask, srM, 0.0).r, edge, feather);
      srSum += srWt;
    }
    if (srSum > 0.0) {
      vec3 srRatio = clamp(srNew * exp2(exposure) / max(srOld, vec3(1e-4)), ${Z(De)}, ${Z(16)});
      srOut = vec4(srRatio, reflection / 100.0 * amount / 100.0 * (srSk / srSum) * srWater);
    }
  }
}
c = srOut;
`;
function Dt(e) {
	return `
if (srMaskOk()) {
  vec4 srM = textureLod(mask, srcUv, 0.0);
  if (view > 0.5) {
    float srS = srEdge(srM.r, edge, feather);
    lin = mix(lin, vec3(0.1, 0.35, 1.0), 0.6 * srS);
    lin = mix(lin, vec3(0.0, 0.8, 0.4), 0.5 * srM.g * (1.0 - srS));
  } else if (amount >= 0.5 && geo.w > 0.5 && srSkyOk()) {
    float srA = amount / 100.0;
    float srK = srEdge(srM.r, edge, feather) * srFade(srcUv.y, geo.y, horizonBlend) * srA;
    vec3 srNew = srSkyAt(srcUv, srRect(geo.x, geo.y, scale, posX, posY), geo.x, flip) * exp2(exposure);
    vec3 srG = oldSky.w > 0.5 && newSky.w > 0.5
      ? srRelight(oldSky.rgb, newSky.rgb, exposure, relightBrightness, relightColour, srA)
      : vec3(1.0);
    vec4 srRf = reflection >= 0.5 ? textureLod(${e}, srcUv, 0.0) : vec4(1.0, 1.0, 1.0, 0.0);
    lin = mix(lin * mix(srG, srRf.rgb, clamp(srRf.a, 0.0, 1.0)), srNew, srK);
  }
}
`;
}
//#endregion
//#region src/stage.ts
function Ot(e) {
	let t = 0;
	for (let n = 0; n < e.length; n++) t = (t << 5) - t + e.charCodeAt(n) | 0;
	return `u_${(t >>> 0).toString(36).slice(0, 4)}_stageResult`;
}
var kt = (e) => ({
	key: e,
	glslType: "float",
	default: c[e],
	range: {
		min: l[e].min,
		max: l[e].max,
		step: l[e].step
	},
	label: u[e]
}), At = (e, t) => ({
	key: e,
	glslType: "vec4",
	default: [
		0,
		0,
		0,
		0
	],
	label: t,
	computed: !0
}), jt = At("geo", "Horizon"), Mt = [
	...Object.keys(c).map(kt),
	jt,
	At("oldSky", "Photo's sky colour"),
	At("newSky", "New sky colour"),
	{
		key: "view",
		glslType: "float",
		default: 0
	}
], Nt = [
	"amount",
	"exposure",
	"scale",
	"posX",
	"posY",
	"flip",
	"edge",
	"feather",
	"reflection",
	"ripple"
];
function Pt() {
	return {
		id: t,
		name: "Sky Replacement",
		phase: "scene-linear",
		priority: 20,
		reads: "current",
		space: {
			encoding: "linear",
			primaries: "rec709"
		},
		glsl: Dt(Ot(t)),
		helpers: wt,
		uniforms: Mt,
		textures: [{
			key: i,
			kind: "dynamic",
			perPhoto: !0
		}, {
			key: "sky",
			kind: "dynamic"
		}],
		passes: [{
			channels: 4,
			glsl: Et,
			helpers: Tt,
			iterations: {
				key: "reflection",
				max: 1
			},
			uniforms: [...Nt.map(kt), jt]
		}],
		dormantWhen: {
			amount: 0,
			view: 0
		},
		presetScope: "per-image",
		dataKeys: ["sky", a]
	};
}
//#endregion
//#region src/index.tsx
var Ft = `${e}.panel`, It = 512, Q = null, $ = [];
function Lt(e) {
	let n = () => e.stores.useDevelopStore.getState();
	return {
		photo: (t) => e.stores.useCatalogStore.getState().photos.find((e) => e.id === t),
		openPhotoId: () => n().photoId,
		openBag: () => n().paramBag,
		setBag: (e) => n().setDynParams(e),
		commit: (e) => n().commitEdit(e),
		sourcePixels: () => e.develop.sourcePixels(),
		savedBag: async (t) => {
			let n = await e.catalog.getEditState(t);
			return n ? n.stack[n.currentIndex]?.paramBag ?? {} : null;
		},
		photoData: (t, n) => e.develop.getPhotoData(t, n),
		putOpenPhotoData: (t, n) => e.develop.putPhotoData(t, n),
		setMaskTexture: (n, r) => e.setStageTexture(t, i, r, n),
		maskInputKey: () => e.develop.maskInputKey(),
		captureMask: async () => {
			let t = await e.develop.captureFloatFrame(n().params, {
				point: "mask",
				maxEdge: It
			});
			return t ? {
				data: t.data,
				width: t.width,
				height: t.height
			} : null;
		},
		network: e.network
	};
}
function Rt() {
	return typeof indexedDB > "u" ? {
		models: St(),
		skies: St()
	} : {
		models: xt(_t),
		skies: xt(vt)
	};
}
function zt() {
	let e = _.stores.useDevelopStore.getState();
	e.setDynParams(h()), e.commitEdit("Sky Replacement reset");
}
function Bt(e) {
	v(e), Q?.dispose();
	let n = Rt(), r = new ut(n.skies, ot);
	Q = new it(Lt(e), Ct(n.models), r), T(Q, dt), e.registerProcessingStage(Pt()), e.setStageTextureProvider(t, i, Q.provideMask), e.setStageTextureProvider(t, "sky", Q.provideSky), e.registerPanel({
		id: Ft,
		title: "Sky Replacement",
		component: ht,
		defaultDock: {
			module: "develop",
			direction: "right",
			width: 280
		},
		modules: ["develop"],
		onReset: zt
	}), re().catch(() => void 0);
	for (let e of $) e();
	let a = Q, o = () => void a.syncOpen(), c = () => void a.refreshValues(), l = (e, t) => e.history !== t.history || e.historyIndex !== t.historyIndex;
	$ = [
		e.stores.useDevelopStore.subscribe((e, t) => {
			if (e.photoId !== t.photoId) return c();
			(e.paramBag[s.strokes] !== t.paramBag[s.strokes] || e.paramBag[s.sky] !== t.paramBag[s.sky]) && o(), l(e, t) && c();
		}),
		e.develop.onSourcePixels(c),
		e.events.onBroadcast((n) => {
			let r = n.type === "edit-update" ? n.payload.photoId : null;
			r && r !== e.stores.useDevelopStore.getState().photoId && e.dropStageTextureVariants(t, i, r);
		}),
		r.onChange(() => e.dropStageTextureVariants(t, "sky")),
		a.onError((e) => x().setState({ error: e }))
	], c();
}
function Vt() {
	for (let e of $) e();
	$ = [], ue("none"), de(!1), Q?.dispose(), Q = null, E(), S();
}
//#endregion
export { Ft as PANEL_ID, Bt as activate, Vt as deactivate, Lt as hostFor };

//# sourceMappingURL=index.js.map