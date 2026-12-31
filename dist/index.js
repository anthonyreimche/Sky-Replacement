//#region src/message.ts
var e = (e, t) => e.replace(/\{(\w+)\}/g, (e, n) => t[n] === void 0 ? e : String(t[n])), t = (t, n = {}) => e(t, n), n = class extends Error {
	key;
	values;
	constructor(e, n = {}) {
		super(t(e, r(n, t))), this.key = e, this.values = n;
	}
};
function r(e, t) {
	return Object.fromEntries(Object.entries(e).map(([e, n]) => [e, n instanceof Error ? i(n, t) : n]));
}
function i(e, t) {
	return e instanceof n ? t(e.key, r(e.values, t)) : e instanceof Error ? e.message : String(e);
}
//#endregion
//#region src/params.ts
var a = "sky-replacement", o = `${a}.sky`, s = [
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
], c = [
	"geo",
	"oldSky",
	"newSky"
], l = "found", u = "mask", d = "strokes", f = (e) => `${o}.${e}`, p = {
	...Object.fromEntries(s.map((e) => [e, f(e)])),
	...Object.fromEntries(c.map((e) => [e, f(e)])),
	[l]: f(l),
	view: f("view"),
	sky: f("sky"),
	strokes: f(d)
}, m = {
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
}, h = {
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
}, g = {
	amount: "Amount",
	exposure: "Sky exposure",
	posX: "Horizontal",
	posY: "Vertical",
	scale: "Scale",
	flip: "Flip",
	edge: "Edge",
	feather: "Feather",
	horizonBlend: "Horizon",
	relightBrightness: "Brightness",
	relightColour: "Colour",
	reflection: "Reflection",
	ripple: "Ripple blur"
}, ee = {
	...g,
	horizonBlend: "Horizon blend",
	relightBrightness: "Relight brightness",
	relightColour: "Relight colour"
}, _ = (e) => typeof e == "number" && Number.isFinite(e);
function v(e) {
	let t = { ...m };
	for (let n of s) {
		let r = e[p[n]];
		_(r) && (t[n] = Math.min(h[n].max, Math.max(h[n].min, r)));
	}
	return t.flip = +(t.flip >= .5), t;
}
function te(e) {
	let t = e?.[p.sky];
	return typeof t == "string" && /^[0-9a-f]{16,64}$/.test(t) ? t : null;
}
var y = (e) => Array.isArray(e) && e.length === 4 && e.every(_);
function b(e, t) {
	let n = e[p[t]];
	return y(n) && n[3] === 1 ? n : null;
}
function x() {
	return Object.fromEntries(Object.values(p).map((e) => [e, void 0]));
}
//#endregion
//#region src/rt.ts
var S, C;
function w(e) {
	C = e, S = e.react;
}
//#endregion
//#region src/store.ts
var ne = () => ({
	busy: null,
	error: null,
	hasModel: null,
	tool: "none",
	brushSize: C.develop.brush.defaults.size,
	brushFeather: C.develop.brush.defaults.feather,
	brushAmount: 1,
	brushPreview: !1,
	showMask: !1
}), T = null;
function E() {
	return T ??= C.stores.create()(ne), T;
}
function re() {
	T = null;
}
function ie(e) {
	switch (e) {
		case "download": return "Downloading the sky model";
		case "detect": return "Finding the sky";
		case "import": return "Adding skies";
		default: return null;
	}
}
var ae = {
	addSky: "Add sky",
	removeSky: "Remove sky",
	addWater: "Add water",
	removeWater: "Remove water"
}, D = null, O = null;
function k(e, t) {
	D = e, O = t;
}
function oe() {
	D = null, O = null;
}
function A() {
	if (!D) throw new n("Sky Replacement isn't running.");
	return D;
}
function se() {
	return D;
}
var j = (e) => i(e, C.i18n.t);
async function M(e, t) {
	let n = E();
	if (!n.getState().busy) {
		n.setState({
			error: null,
			busy: e
		});
		try {
			await t();
		} catch (e) {
			n.setState({ error: j(e) });
		} finally {
			n.setState({ busy: null });
		}
	}
}
async function N() {
	E().setState({ hasModel: await A().hasModel() });
}
async function P() {
	await A().hasModel() || (E().setState({ busy: "download" }), await A().downloadModel(), E().setState({
		hasModel: !0,
		busy: "detect"
	}));
}
function ce() {
	return M("detect", async () => {
		await P(), await A().detectOpen();
	});
}
function le(e, t) {
	return M("detect", async () => {
		A().openMask() || await P(), await A().chooseSky(e, `Sky Replacement: ${t}`);
	});
}
function ue() {
	return M("detect", () => A().removeSky());
}
function de(e) {
	return M("import", async () => {
		let t = [];
		for (let n of e) try {
			await A().library.add(n);
		} catch (e) {
			t.push(j(e));
		}
		if (t.length > 0) throw Error(t.join(" "));
	});
}
var F = {
	size: "brushSize",
	feather: "brushFeather",
	opacity: "brushAmount"
};
function I(e, t) {
	let n = E().getState();
	if (n.tool === "none") return !1;
	let r = C.develop.brush.step(e, {
		size: n.brushSize,
		feather: n.brushFeather,
		opacity: n.brushAmount
	}), i = r && r.key !== "flow" ? F[r.key] : null;
	return !r || !i ? !1 : (t && E().setState({ [i]: r.value }), !0);
}
function fe(e) {
	E().setState({ tool: e }), e === "none" || !O ? C.develop.setCanvasTool(null) : C.develop.setCanvasTool({
		overlay: O,
		zoomable: !0,
		onEscape: () => E().setState({ tool: "none" }),
		onAction: (e) => I(e, !0),
		wants: (e) => I(e, !1)
	});
}
function pe(e) {
	E().setState({ showMask: e }), C.develop.setViewValues(e ? { [p.view]: 1 } : null);
}
function L(e, t) {
	let n = E().getState();
	return {
		target: e === "addSky" || e === "removeSky" ? "sky" : "water",
		dir: e === "addSky" || e === "addWater" ? 1 : -1,
		amount: n.brushAmount,
		feather: n.brushFeather,
		dabs: t
	};
}
var me = (e) => `Sky Replacement: ${ae[e]}`;
function he(e) {
	A().paint(e).catch((e) => E().setState({ error: j(e) }));
}
async function ge(e, t) {
	try {
		await A().paint(e, t);
	} catch (e) {
		E().setState({ error: j(e) });
	}
}
function _e() {
	return C.stores.useDevelopStore.getState().paramBag[p.strokes];
}
//#endregion
//#region src/placement.ts
var ve = (e, t) => {
	let n = [...e].sort((e, t) => e - t);
	return n[Math.floor(t * (n.length - 1))];
};
function ye(e) {
	let { width: t, height: n, sky: r } = e, i = [];
	for (let e = 0; e < t; e++) for (let a = n - 1; a >= 0; a--) if (r[a * t + e] >= .5) {
		i.push((a + 1) / n);
		break;
	}
	return i.length === 0 ? null : ve(i, .99);
}
var be = .02;
function xe(e, t) {
	let { width: n, height: r, water: i } = e, a = Math.min(r - 1, Math.max(0, Math.round(t * r))), o = [];
	for (let e = 0; e < n; e++) for (let t = a; t < r; t++) if (i[t * n + e] >= .5) {
		o.push(t / r);
		break;
	}
	return o.length < Math.max(1, be * n) ? t : Math.max(t, ve(o, .5));
}
function Se(e) {
	let t = Math.max(e.aspect / e.skyAspect, e.horizon, .001) * e.scale / 100, n = t * e.skyAspect, r = e.aspect / 2 + e.posX / 100 * Math.max(n - e.aspect, 0) / 2, i = e.horizon + e.posY / 100 * Math.max(t - e.horizon, 0);
	return {
		left: r - n / 2,
		top: i - t,
		width: n,
		height: t
	};
}
var Ce = (e) => Math.min(1, Math.max(0, e));
function we(e, t, n, r, i) {
	let a = Ce((e * r - n.left) / n.width);
	return [i ? 1 - a : a, Ce((t - n.top) / n.height)];
}
//#endregion
//#region src/library/texture.ts
var Te = [
	255,
	0,
	255,
	128
];
function Ee(e) {
	let { width: t, height: n } = e, r = new Uint8Array(4 * t * (n + 1));
	for (let e = 0; e < t; e++) r.set(Te, 4 * e);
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
function R(e) {
	return e <= .04045 ? e / 12.92 : ((e + .055) / 1.055) ** 2.4;
}
var De = .45, Oe = .02, ke = .48, Ae = .3, je = .5, Me = 1 / 16, Ne = .03, Pe = 256;
function Fe(e, t) {
	let n = Math.max(1, Math.round(Math.max(e.width, e.height) / Pe));
	for (let r = 0; r < e.height; r += n) for (let i = 0; i < e.width; i += n) {
		let n = e.sky[r * e.width + i];
		n >= .5 && t((i + .5) / e.width, (r + .5) / e.height, n);
	}
}
function Ie(e, t) {
	let n = [
		0,
		0,
		0
	], r = 0;
	return Fe(e, (e, i, a) => {
		let o = t(e, i);
		for (let e = 0; e < 3; e++) n[e] += a * o[e];
		r += a;
	}), r > 0 ? [
		n[0] / r,
		n[1] / r,
		n[2] / r
	] : null;
}
function Le(e, t) {
	return Ie(t, (t, n) => {
		let r = Math.min(e.width - 1, Math.floor(t * e.width)), i = 4 * (Math.min(e.height - 1, Math.floor(n * e.height)) * e.width + r);
		return [
			e.data[i],
			e.data[i + 1],
			e.data[i + 2]
		];
	});
}
function Re(e, t, n) {
	let r = Se(n);
	return Ie(t, (t, i) => {
		let [a, o] = we(t, i, r, n.aspect, n.flip), s = Math.min(e.width - 1, Math.floor(a * e.width)), c = 4 * (Math.min(e.height - 1, Math.floor(o * e.height)) * e.width + s);
		return [
			R(e.data[c] / 255),
			R(e.data[c + 1] / 255),
			R(e.data[c + 2] / 255)
		];
	});
}
//#endregion
//#region src/seg/seg-worker.ts?worker&inline
var ze = "(function(){let e=[21,26,60,109,128];function t(e,t){let n=Math.min(1,1024/Math.max(e,t));return{width:Math.max(1,Math.round(e*n)),height:Math.max(1,Math.round(t*n))}}function n(t,n,r){let i=new Float32Array(r),a=new Float32Array(r),o=new Float32Array(r).fill(-1/0);for(let e=0;e<n;e++){let n=e*r;for(let e=0;e<r;e++)t[n+e]>o[e]&&(o[e]=t[n+e])}let s=new Float32Array(r),c=(e,n)=>{let i=n*r;for(let n=0;n<r;n++){let r=t[i+n]-o[n];r>-20&&(e[n]+=Math.exp(r))}};for(let e=0;e<n;e++)c(s,e);c(i,2);for(let t of e)c(a,t);for(let e=0;e<r;e++)i[e]/=s[e],a[e]=Math.min(1,a[e]/s[e]);return{sky:i,water:a}}function r(e,t,n,r,i){let a=new Float32Array(r*i),o=t/r,s=n/i;for(let c=0;c<i;c++){let i=Math.min(n-1,Math.max(0,(c+.5)*s-.5)),l=Math.floor(i),u=Math.min(n-1,l+1),d=i-l;for(let n=0;n<r;n++){let i=Math.min(t-1,Math.max(0,(n+.5)*o-.5)),s=Math.floor(i),f=Math.min(t-1,s+1),p=i-s,m=e[l*t+s]*(1-p)+e[l*t+f]*p,h=e[u*t+s]*(1-p)+e[u*t+f]*p;a[c*r+n]=m*(1-d)+h*d}}return a}function i(e,t,n,r){let i=new Float64Array((t+1)*(n+1));for(let r=0;r<n;r++){let n=0;for(let a=0;a<t;a++)n+=e[r*t+a],i[(r+1)*(t+1)+a+1]=i[r*(t+1)+a+1]+n}let a=new Float32Array(t*n);for(let e=0;e<n;e++){let o=Math.max(0,e-r),s=Math.min(n,e+r+1);for(let n=0;n<t;n++){let c=Math.max(0,n-r),l=Math.min(t,n+r+1),u=i[s*(t+1)+l]-i[o*(t+1)+l]-i[s*(t+1)+c]+i[o*(t+1)+c];a[e*t+n]=u/((l-c)*(s-o))}}return a}function a(e,t,n,r,a,o){let s=n*r,[c,l,u]=e,d=(e,t)=>{let n=new Float32Array(s);for(let r=0;r<s;r++)n[r]=e[r]*t[r];return n},f=e=>i(e,n,r,a),p=[f(c),f(l),f(u)],m=f(t),h=[f(d(c,t)),f(d(l,t)),f(d(u,t))],g=f(d(c,c)),_=f(d(c,l)),v=f(d(c,u)),y=f(d(l,l)),b=f(d(l,u)),x=f(d(u,u)),S=[new Float32Array(s),new Float32Array(s),new Float32Array(s)],C=new Float32Array(s);for(let e=0;e<s;e++){let t=h[0][e]-p[0][e]*m[e],n=h[1][e]-p[1][e]*m[e],r=h[2][e]-p[2][e]*m[e],i=g[e]-p[0][e]*p[0][e]+o,a=_[e]-p[0][e]*p[1][e],s=v[e]-p[0][e]*p[2][e],c=y[e]-p[1][e]*p[1][e]+o,l=b[e]-p[1][e]*p[2][e],u=x[e]-p[2][e]*p[2][e]+o,d=c*u-l*l,f=s*l-a*u,w=a*l-s*c,T=i*u-s*s,E=a*s-i*l,D=i*c-a*a,O=i*d+a*f+s*w,k=(d*t+f*n+w*r)/O,A=(f*t+T*n+E*r)/O,j=(w*t+E*n+D*r)/O;S[0][e]=k,S[1][e]=A,S[2][e]=j,C[e]=m[e]-k*p[0][e]-A*p[1][e]-j*p[2][e]}let w=S.map(f),T=f(C),E=new Float32Array(s);for(let e=0;e<s;e++)E[e]=w[0][e]*c[e]+w[1][e]*l[e]+w[2][e]*u[e]+T[e];return E}function o(e,t){let n=[new Float32Array(t),new Float32Array(t),new Float32Array(t)];for(let r=0;r<t;r++)for(let t=0;t<3;t++)n[t][r]=e[4*r+t]/255;return n}function s(e,t,n,r){let i=new Float32Array(t*n);for(let a=0;a<n;a++)for(let n=0;n<t;n++){let o=0;for(let i=Math.max(0,n-r);i<=Math.min(t-1,n+r);i++)o=Math.max(o,e[a*t+i]);i[a*t+n]=o}let a=new Float32Array(t*n);for(let e=0;e<t;e++)for(let o=0;o<n;o++){let s=0;for(let a=Math.max(0,o-r);a<=Math.min(n-1,o+r);a++)s=Math.max(s,i[a*t+e]);a[o*t+e]=s}return a}function c(e,t){let{width:n,height:r}=t,i=o(t.data,n*r),s=e=>a(i,e,n,r,6,4e-4).map(e=>Math.min(1,Math.max(0,e)));return{width:n,height:r,sky:s(e.sky),water:s(e.water)}}let l=[.485,.456,.406],u=[.229,.224,.225];function d(e,t,n){let i=262144,a=new Float32Array(3*i),o=new Float32Array(t*n);for(let s=0;s<3;s++){for(let r=0;r<t*n;r++)o[r]=e[4*r+s]/255;let c=r(o,t,n,512,512);for(let e=0;e<i;e++)a[s*i+e]=(c[e]-l[s])/u[s]}return a}function f(e,t,n,i,a){if(i===t&&a===n)return Uint8ClampedArray.from(e);let o=new Uint8ClampedArray(4*i*a),s=new Float32Array(t*n);for(let c=0;c<4;c++){for(let r=0;r<t*n;r++)s[r]=e[4*r+c];let l=r(s,t,n,i,a);for(let e=0;e<i*a;e++)o[4*e+c]=l[e]}return o}function p(e){if(e<=512)return[0];let t=Math.ceil((e-512)/256)+1;return Array.from({length:t},(n,r)=>Math.round(r*(e-512)/(t-1)))}function m(e,t,n,r,i){let a=262144,o=new Float32Array(3*a);for(let s=0;s<512;s++){let c=Math.min(n-1,i+s);for(let n=0;n<512;n++){let i=4*(c*t+Math.min(t-1,r+n));for(let t=0;t<3;t++)o[t*a+s*512+n]=(e[i+t]/255-l[t])/u[t]}}return o}let h=e=>Math.max(.05,Math.min(1,(e+1)/64));async function g(e,i,a,o){let l=t(a,o),u=l.width,g=l.height,_=f(i,a,o,u,g),v=262144,y=await e(d(_,u,g)),b=n(y.logits,y.classes,v),x=r(b.sky,512,512,u,g),S=r(b.water,512,512,u,g);if(u<=512&&g<=512)return c({sky:x,water:S},{data:_,width:u,height:g});let C=new Float32Array(u*g),w=new Float32Array(u*g),T=new Float32Array(u*g);for(let t of p(g))for(let r of p(u)){let i=await e(m(_,u,g,r,t)),a=n(i.logits,i.classes,v);for(let e=0;e<512&&t+e<g;e++){let n=h(Math.min(e,511-e));for(let i=0;i<512&&r+i<u;i++){let o=n*h(Math.min(i,511-i)),s=(t+e)*u+r+i;C[s]+=o*a.sky[e*512+i],w[s]+=o*a.water[e*512+i],T[s]+=o}}}let E=r(s(b.sky,512,512,12),512,512,u,g),D=r(s(b.water,512,512,12),512,512,u,g);for(let e=0;e<u*g;e++)C[e]=Math.min(C[e]/T[e],E[e]),w[e]=Math.min(w[e]/T[e],D[e]);return c({sky:C,water:w},{data:_,width:u,height:g})}let _=null,v=null,y=(e,t=[])=>postMessage(e,{transfer:t}),b=e=>e instanceof Error?e.message:String(e);async function x(e){_=await import(\n/* @vite-ignore */\ne.ortUrl),_.env.wasm.wasmPaths=e.wasmBase,_.env.wasm.proxy=!1,_.env.wasm.numThreads=e.threads,_.env.wasm.initTimeout=e.initTimeoutMs,v=await _.InferenceSession.create(new Uint8Array(e.model),{executionProviders:[`wasm`]})}async function S(e){let t=_,n=v;if(!t||!n)throw Error(`the sky model isn't loaded`);let r=await g(async e=>{let r=(await n.run({[n.inputNames[0]]:new t.Tensor(`float32`,e,[1,3,512,512])}))[n.outputNames[0]];return{logits:r.data,classes:r.dims[1]}},e.rgba,e.width,e.height);y({kind:`mask`,id:e.id,width:r.width,height:r.height,sky:r.sky,water:r.water},[r.sky.buffer,r.water.buffer])}onmessage=e=>{let t=e.data;t.kind===`init`?x(t).then(()=>y({kind:`ready`}),e=>y({kind:`error`,message:b(e)})):S(t).catch(e=>y({kind:`error`,id:t.id,message:b(e)}))}})();\n//# sourceMappingURL=seg-worker-BEcIKYKM.js.map", Be = typeof self < "u" && self.Blob && new Blob(["(self.URL || self.webkitURL).revokeObjectURL(self.location.href);", ze], { type: "text/javascript;charset=utf-8" });
function Ve(e) {
	let t;
	try {
		if (t = Be && (self.URL || self.webkitURL).createObjectURL(Be), !t) throw "";
		let n = new Worker(t, { name: e?.name });
		return n.addEventListener("error", () => {
			(self.URL || self.webkitURL).revokeObjectURL(t);
		}), n;
	} catch {
		return new Worker("data:text/javascript;charset=utf-8," + encodeURIComponent(ze), { name: e?.name });
	}
}
//#endregion
//#region src/seg/estimator.ts
function He() {
	return typeof crossOriginIsolated > "u" || !crossOriginIsolated ? 1 : Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));
}
var Ue = {
	initMs: 6e4,
	runMs: 18e4,
	idleMs: 6e4
}, We = class {
	options;
	worker = null;
	starting = null;
	queue = Promise.resolve();
	idle = null;
	next = 1;
	open;
	times;
	constructor(e) {
		this.options = e, this.open = e.open ?? (() => new Ve({ name: "Sky Replacement sky model" })), this.times = e.times ?? Ue;
	}
	async startWith(e) {
		let t = await this.options.loadModel(), r = this.open(), i = C.assetUrl("dist/ort/ort.wasm.min.mjs"), a = {
			kind: "init",
			ortUrl: i,
			wasmBase: new URL(".", i).href,
			threads: e,
			initTimeoutMs: this.times.initMs,
			model: t
		};
		try {
			return await new Promise((e, i) => {
				let o = setTimeout(() => i(new n("The sky model took too long to load.")), this.times.initMs + 5e3);
				r.onmessage = ({ data: t }) => {
					clearTimeout(o), t.kind === "ready" ? e() : i(new n("The sky model wouldn't load: {reason}", { reason: t.kind === "error" ? t.message : new n("no answer") }));
				}, r.onerror = (e) => {
					clearTimeout(o), i(new n("The sky model's worker stopped: {reason}", { reason: e.message || new n("unknown error") }));
				}, r.postMessage(a, [t]);
			}), r;
		} catch (e) {
			throw r.terminate(), e;
		}
	}
	ready() {
		if (this.worker) return Promise.resolve(this.worker);
		let e = this.options.threads ?? He();
		return this.starting ??= this.startWith(e).catch((t) => e > 1 ? this.startWith(1) : Promise.reject(t)).then((e) => this.worker = e).finally(() => this.starting = null), this.starting;
	}
	run(e, t) {
		let r = this.next++, i = t.data.slice();
		return new Promise((a, o) => {
			let s = setTimeout(() => {
				this.stop(), o(new n("The sky detection took too long and was stopped."));
			}, this.times.runMs);
			e.onmessage = ({ data: e }) => {
				e.kind !== "ready" && e.id === r && (clearTimeout(s), e.kind === "mask" ? a({
					width: e.width,
					height: e.height,
					sky: e.sky,
					water: e.water
				}) : o(new n("The sky detection failed: {reason}", { reason: e.message })));
			}, e.onerror = (e) => {
				clearTimeout(s), this.stop(), o(new n("The sky model's worker stopped: {reason}", { reason: e.message || new n("unknown error") }));
			};
			let c = {
				kind: "run",
				id: r,
				rgba: i,
				width: t.width,
				height: t.height
			};
			e.postMessage(c, [i.buffer]);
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
}, Ge = "sky-mask", z = 843926355, B = 16;
function V(e) {
	let t = 2166136261;
	for (let n = 0; n < e.length; n++) t ^= e.charCodeAt(n), t = Math.imul(t, 16777619);
	return t >>> 0;
}
var H = (e) => Math.round(Math.min(1, Math.max(0, e)) * 255);
function Ke(e, t, n = V(t)) {
	let r = e.width * e.height, i = new Uint8Array(B + 2 * r), a = new DataView(i.buffer);
	a.setUint32(0, z, !0), a.setUint16(4, e.width, !0), a.setUint16(6, e.height, !0), a.setUint32(8, V(t), !0), a.setUint32(12, n === V(t) ? 0 : n, !0);
	for (let t = 0; t < r; t++) i[B + t] = H(e.sky[t]), i[B + r + t] = H(e.water[t]);
	return i;
}
function qe(e) {
	if (!e || e.byteLength < B) return null;
	let t = new DataView(e.buffer, e.byteOffset, e.byteLength);
	return t.getUint32(0, !0) === z ? {
		source: t.getUint32(8, !0),
		strokes: t.getUint32(12, !0)
	} : null;
}
function Je(e, t) {
	if (!e || e.byteLength < B) return null;
	let n = new DataView(e.buffer, e.byteOffset, e.byteLength);
	if (n.getUint32(0, !0) !== z || n.getUint32(8, !0) !== V(t)) return null;
	let r = n.getUint16(4, !0), i = n.getUint16(6, !0), a = r * i;
	if (a === 0 || e.byteLength !== B + 2 * a) return null;
	let o = new Float32Array(a), s = new Float32Array(a);
	for (let t = 0; t < a; t++) o[t] = e[B + t] / 255, s[t] = e[B + a + t] / 255;
	return {
		width: r,
		height: i,
		sky: o,
		water: s
	};
}
function U(e, t) {
	let n = e.width * e.height, r = new Uint8Array(4 * n);
	for (let t = 0; t < n; t++) r[4 * t] = H(e.sky[t]), r[4 * t + 1] = H(e.water[t]), r[4 * t + 3] = 128;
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
var W = {
	url: "https://huggingface.co/srom5/pp-mobileseg-base-ade20k-onnx/resolve/3d2263fef56e6e9ad46292c76df5bde354ff9261/pp-mobileseg-base.onnx",
	sha256: "7ce5e6dd5ca4496bab5b995dc14b6c5218d48f75c0abbb5c90093473614c033f",
	bytes: 24139151
}, Ye = 9e5;
async function Xe(e) {
	let t = (e instanceof Uint8Array ? e : new Uint8Array(e)).slice(), n = new Uint8Array(await crypto.subtle.digest("SHA-256", t));
	return Array.from(n, (e) => e.toString(16).padStart(2, "0")).join("");
}
async function Ze(e, t) {
	let r;
	try {
		r = await e.fetch(W.url, { timeoutMs: Ye });
	} catch (e) {
		throw new n("The sky model couldn't be downloaded: {reason}", { reason: e instanceof Error ? e : String(e) });
	}
	if (!r.ok) throw new n("The sky model couldn't be downloaded (the server answered {status}).", { status: r.status });
	let i = await r.arrayBuffer();
	if (await Xe(i) !== W.sha256) throw new n("The downloaded sky model isn't the expected file, so it wasn't used.");
	await t.putModel(W.sha256, i);
}
async function Qe(e) {
	let t = await e.getModel(W.sha256);
	if (!t) throw new n("Sky Replacement's sky model isn't downloaded yet: choose Detect sky in its panel.");
	if (await Xe(t) !== W.sha256) throw await e.deleteModel(W.sha256), new n("Sky Replacement's kept sky model was damaged and has been removed: choose Detect sky to download it again.");
	return t;
}
//#endregion
//#region src/seg/strokes.ts
var G = (e) => typeof e == "number" && Number.isFinite(e), $e = (e) => Math.min(1, Math.max(0, e));
function et(e) {
	if (!Array.isArray(e)) return [];
	let t = [];
	for (let n of e) {
		if (typeof n != "object" || !n) continue;
		let { target: e, dir: r, amount: i, feather: a, dabs: o, src: s } = n;
		if (e !== "sky" && e !== "water" || r !== 1 && r !== -1 || !G(i) || !G(a) || !Array.isArray(o) || o.length === 0 || o.length % 3 != 0 || !o.every(G)) continue;
		let c = {
			target: e,
			dir: r,
			amount: $e(i),
			feather: $e(a),
			dabs: o
		};
		G(s) && (c.src = s), t.push(c);
	}
	return t;
}
function tt(e, t) {
	if (e >= 1) return 0;
	let n = 1 - t;
	if (e <= n) return 1;
	let r = (e - n) / (1 - n);
	return 1 - r * r * (3 - 2 * r);
}
function nt(e, t) {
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
				let i = tt(Math.hypot(r - l, t - u) / d, e.feather), o = t * n + r;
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
var rt = (e) => Math.round(e * 1e5) / 1e5, it = (e) => `${e.copyOf ?? e.id}|${e.relPath}|${e.fileSize}|${e.rotation ?? 0}`;
function K({ fileRevision: e }) {
	return e?.includes(".") ? e : void 0;
}
function q(e) {
	let t = K(e);
	return t ? `${it(e)}|${t}` : it(e);
}
var J = (e) => V(it(e));
function at(e) {
	let t = K(e);
	return t === void 0 ? void 0 : V(t) >>> 8;
}
var ot = [
	0,
	90,
	180,
	270
];
function st(e, t) {
	let n = qe(e);
	if (!n || ot.filter((e) => e !== (t.rotation ?? 0)).map((e) => ({
		...t,
		rotation: e
	})).some((e) => n.source === V(q(e)) || n.source === J(e))) return null;
	let r = n.strokes || n.source;
	return r === J(t) || r === V(q(t)) ? null : r;
}
var ct = "Sky Replacement hasn't found this photo's sky yet: open it in Develop to detect it.", lt = "This photo's sky ({id}) isn't in your Sky Replacement library on this computer: choose another sky, or add the same image again.", ut = (e) => new n(lt, { id: e.slice(0, 8) }), dt = 6, ft = 256, pt = 1e-6, mt = class extends Error {
	constructor() {
		super("The photo is still loading.");
	}
}, ht = (e, t) => e === null || t === null ? e === t : e.every((e, n) => Math.abs(e - t[n]) <= pt), gt = class {
	host;
	models;
	library;
	makeEstimator;
	bases = /* @__PURE__ */ new Map();
	making = /* @__PURE__ */ new Map();
	earlier = /* @__PURE__ */ new Map();
	outdated = null;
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
	waiting = [];
	valuing = null;
	valueAgain = !1;
	constructor(e, t, n, r = (e) => new We({ loadModel: e })) {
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
		for (let t of this.errorListeners) t(e);
	}
	sourceChanged() {
		this.outdated = this.host.sourcePixels();
	}
	sourcePixels() {
		let e = this.host.sourcePixels();
		return e === this.outdated ? null : (this.outdated = null, e);
	}
	hasModel() {
		return this.models.hasModel(W.sha256).catch(() => !1);
	}
	downloadModel() {
		return Ze(this.host.network, this.models);
	}
	remember(e, t) {
		for (this.bases.delete(e), this.bases.set(e, t); this.bases.size > dt;) this.bases.delete(this.bases.keys().next().value);
	}
	base(e, t) {
		let n = q(e), r = this.bases.get(n);
		if (r) return this.remember(n, r), Promise.resolve(r);
		let i = this.making.get(n);
		if (i) return t ? i.then((n) => n ?? this.base(e, t)) : i;
		let a = this.make(e, t);
		return this.making.set(n, a), a.then((e) => {
			this.making.delete(n), e && this.remember(n, e);
		}, () => this.making.delete(n)), a;
	}
	async make(e, t) {
		let r = q(e);
		for (let t of e.copyOf ? [e.id, e.copyOf] : [e.id]) {
			let n = await this.host.photoData(Ge, t).catch(() => null), i = st(n, e);
			i !== null && !this.earlier.has(r) && this.earlier.set(r, i);
			let a = Je(n, r);
			if (a) return t === e.id && this.kept.add(`${e.id}|${r}`), a;
		}
		if (!t) return null;
		if (!await this.hasModel()) throw new n("Sky Replacement's sky model isn't downloaded yet: choose Detect sky in its panel.");
		return this.estimator ??= this.makeEstimator(() => Qe(this.models)), this.estimator.estimate(t);
	}
	markOf(e) {
		return this.earlier.get(q(e)) ?? J(e);
	}
	owns(e, { src: t }) {
		return t === void 0 || t === J(e) || t === this.earlier.get(q(e));
	}
	strokesOf(e, t) {
		return et(e?.[p.strokes]).filter((e) => this.owns(t, e));
	}
	shownFor(e) {
		return this.shown?.photoId === e.id && this.shown.sourceKey === q(e) ? this.shown.mask : null;
	}
	wantsSky(e) {
		return te(e) !== null && v(e ?? {}).amount >= .5;
	}
	provideMask = async (e, t) => {
		let r = this.host.photo(e);
		if (!r) return null;
		let i = e === this.host.openPhotoId(), a = i ? this.host.openBag() : await this.host.savedBag(e);
		i && !this.shownFor(r) && await this.syncing;
		let o = i ? this.shownFor(r) : null;
		if (o) return U(o, this.version);
		let s = await (i && this.wantsSky(a) ? this.openBase(r, t) : this.base(r, null));
		if (t.aborted) return null;
		if (!s) {
			if (this.wantsSky(a)) throw new n(ct);
			return null;
		}
		return U(nt(s, this.strokesOf(a, r)), 1);
	};
	async openBase(e, t) {
		for (;;) {
			let n = this.host.photo(e.id) ?? e, r = await this.hasModel() && this.host.openPhotoId() === e.id && this.host.inDevelop(), i = r ? this.sourcePixels() : null, a = await this.base(n, i);
			if (a || i || !r || t.aborted) return a;
			this.sourcePixels() || await new Promise((e) => {
				this.waiting.push(e), t.addEventListener("abort", () => e(), { once: !0 });
			});
		}
	}
	skyAt(e, t) {
		let n = `${e}|${t ?? "full"}`, r = this.skyPixels.get(n);
		return r || (r = this.library.pixels(e, t).catch(() => null), this.skyPixels.set(n, r), t === void 0 && r.finally(() => this.skyPixels.delete(n))), r;
	}
	provideSky = async (e, t) => {
		let n = await this.skyAt(e);
		if (t.aborted) return null;
		if (!n) throw ut(e);
		return Ee(n);
	};
	syncOpen() {
		return this.syncAgain = !0, this.syncing ||= (async () => {
			for (; this.syncAgain;) {
				this.syncAgain = !1;
				try {
					await this.syncOnce();
				} catch (e) {
					e instanceof mt || this.report(e);
				}
			}
			this.syncing = null;
		})(), this.syncing;
	}
	clearShown() {
		this.shown && (this.host.setMaskTexture(this.shown.photoId, null), this.shown = null, this.changed());
	}
	async syncOnce() {
		for (let e of this.waiting.splice(0)) e();
		let e = this.host.openPhotoId(), t = e ? this.host.photo(e) : void 0;
		if ((!t || !this.shownFor(t)) && this.clearShown(), !t) return;
		let n = this.host.openBag(), r = this.wantsSky(n) && await this.hasModel(), i = r ? this.sourcePixels() : null, a = await this.base(t, i);
		if (this.host.openPhotoId() !== t.id) return;
		if (!a && r && !i) throw new mt();
		if (!a) {
			this.clearShown();
			return;
		}
		let o = this.strokesOf(n, t), s = q(t), c = `${s}|${JSON.stringify(o)}`;
		if (this.keep(t, a), this.shown?.sig === c && this.shown.photoId === t.id) return;
		let l = nt(a, o);
		this.shown = {
			photoId: t.id,
			sourceKey: s,
			sig: c,
			mask: l
		}, this.host.setMaskTexture(t.id, U(l, ++this.version)), this.changed();
	}
	keep(e, t) {
		let n = q(e), r = `${e.id}|${n}`;
		this.kept.has(r) || (this.host.putOpenPhotoData(Ge, Ke(t, n, this.markOf(e))), this.kept.add(r));
	}
	openPhoto() {
		let e = this.host.openPhotoId(), t = e ? this.host.photo(e) : void 0;
		if (!t) throw new n("Open a photo in Develop first.");
		return t;
	}
	async detectOpen() {
		await this.detect(this.openPhoto()), await this.refreshValues();
	}
	async detect(e) {
		let t = this.sourcePixels();
		if (!t) throw new n("The photo is still loading: try again in a moment.");
		await this.base(e, t), await this.syncOpen();
	}
	ownStrokes(e) {
		let t = this.host.openPhotoId(), n = t ? this.host.photo(t) : void 0;
		return n ? this.strokesOf(e, n) : [];
	}
	openMask() {
		return this.shown && this.shown.photoId === this.host.openPhotoId() ? this.shown.mask : null;
	}
	async chooseSky(e, t) {
		let n = this.openPhoto();
		if (this.openMask() || await this.detect(n), this.host.openPhotoId() !== n.id) return;
		let r = { [p.sky]: e };
		v(this.host.openBag()).amount < .5 && (r[p.amount] = 100), this.host.setBag(r), await this.host.commit(t, p.amount in r ? "New sky · Amount 100" : "New sky"), await this.refreshValues();
	}
	async removeSky() {
		this.openPhoto(), this.host.setBag({
			[p.sky]: void 0,
			[p.amount]: void 0
		}), await this.host.commit("Sky Replacement: no sky", "Sky removed · Amount 0");
	}
	async paint(e, t) {
		let n = this.openPhoto(), r = this.markOf(n), i = this.openMask() !== null, a = e.flatMap((e) => this.owns(n, e) ? [{
			...e,
			src: r
		}] : i ? [] : [e]);
		this.host.setBag({ [p.strokes]: a.length > 0 ? a : void 0 }), await this.syncOpen(), t && (await this.host.commit(t), await this.refreshValues());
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
		let r = Le(this.capture.frame, t);
		return r ? [...r, 1] : null;
	}
	async valuesOnce() {
		let e = this.host.openPhotoId(), t = e ? this.host.photo(e) : void 0, n = this.openMask();
		if (!e || !t || !n) return;
		let r = this.host.openBag(), i = ye(n), a = n.width / n.height, o = i === null ? null : [
			a,
			i,
			xe(n, i),
			1
		], s = te(r), c = v(r), l = null;
		if (s && i !== null) {
			let e = await this.skyAt(s, ft), t = await this.library.get(s), r = e && t ? Re(e, n, {
				aspect: a,
				horizon: i,
				skyAspect: t.width / t.height,
				scale: c.scale,
				posX: c.posX,
				posY: c.posY,
				flip: c.flip > .5
			}) : null;
			l = r ? [...r, 1] : null;
		}
		let u = await this.oldSkyOf(e, n);
		if (this.host.openPhotoId() !== e) return;
		let d = this.host.openBag(), f = {}, m = (e, t) => {
			ht(b(d, e), t) || (f[p[e]] = t ?? void 0);
		};
		m("geo", o), m("oldSky", u), m("newSky", l), d[p.found] !== at(t) && (f[p.found] = at(t)), Object.keys(f).length !== 0 && (this.host.setBag(f), await this.host.commit("Sky Replacement: sky colours"));
	}
	dispose() {
		this.shown && this.host.setMaskTexture(this.shown.photoId, null), this.estimator?.dispose(), this.estimator = null, this.listeners.clear(), this.errorListeners.clear(), this.bases.clear(), this.skyPixels.clear(), this.capture = null, this.waiting = [], this.shown = null;
	}
}, _t = (e, t, n) => {
	let r = Math.min(1, n / Math.max(e, t));
	return {
		width: Math.max(1, Math.round(e * r)),
		height: Math.max(1, Math.round(t * r))
	};
};
async function vt(e, t) {
	let r = _t(e.width, e.height, t), i = new OffscreenCanvas(r.width, r.height), a = i.getContext("2d");
	if (!a) throw new n("the window couldn't draw it");
	return a.imageSmoothingQuality = "high", a.drawImage(e, 0, 0, r.width, r.height), i;
}
var yt = {
	async prepare(e, t, n) {
		let r = await createImageBitmap(e, {
			imageOrientation: "from-image",
			colorSpaceConversion: "default"
		});
		try {
			let e = await vt(r, t), i = await vt(r, n);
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
		let r = await createImageBitmap(e);
		try {
			let e = await vt(r, t ?? Math.max(r.width, r.height)), i = e.getContext("2d");
			if (!i) throw new n("the window couldn't read the sky");
			return {
				data: i.getImageData(0, 0, e.width, e.height).data,
				width: e.width,
				height: e.height
			};
		} finally {
			r.close();
		}
	}
}, bt = 4096;
async function xt(e) {
	return (await Xe(new Uint8Array(await e.arrayBuffer()))).slice(0, 32);
}
var St = (e) => (e instanceof File ? e.name.replace(/\.[^.]+$/, "").trim() : "") || "Sky", Ct = class {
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
		let t = await xt(e), r = await this.store.get(t);
		if (r) return r;
		let i;
		try {
			i = await this.codec.prepare(e, bt, 192);
		} catch (t) {
			throw new n("{name} couldn't be read as an image: {reason}", {
				name: St(e),
				reason: t instanceof Error ? t : String(t)
			});
		}
		let a = {
			id: t,
			name: St(e),
			...i,
			added: this.now()
		};
		return await this.store.put(t, a), this.changed(), a;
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
function wt(e) {
	let { toImage: t, radiusToScreen: n } = C.develop.useDevelopOverlay(), r = E()(), i = S.useRef(null), [a, o] = S.useState(null), [s, c] = S.useState(null), l = r.tool;
	S.useEffect(() => C.develop.setCanvasCursor("crosshair", { priority: 20 }), []);
	let u = n ? n(r.brushSize) : 0, d = (e) => {
		if (!t) return null;
		let n = t(e.x, e.y);
		return [
			rt(n.x),
			rt(n.y),
			rt(r.brushSize)
		];
	}, f = (e) => {
		if (e.button !== 0 || !i.current || l === "none") return;
		let t = C.develop.framePoint(i.current, e.clientX, e.clientY), n = d(t);
		if (!n) return;
		i.current.setPointerCapture(e.pointerId);
		let r = L(l, n), a = et(_e());
		o({
			stroke: r,
			before: a,
			last: t
		}), he([...a, r]);
	}, p = (e) => {
		if (!i.current) return;
		let t = C.develop.framePoint(i.current, e.clientX, e.clientY);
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
		}), he([...a.before, r]);
	}, m = () => {
		let e = a;
		o(null), e && l !== "none" && ge([...e.before, e.stroke], me(l));
	};
	return /* @__PURE__ */ S.createElement("div", {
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
	}, l !== "none" && /* @__PURE__ */ S.createElement(C.develop.BrushCursor, {
		at: r.brushPreview ? "centre" : s,
		size: r.brushSize,
		feather: r.brushFeather,
		erase: l === "removeSky" || l === "removeWater"
	}));
}
//#endregion
//#region src/Panel.tsx
var Tt = "Sky Replacement", Y = {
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
	strength: "The brush's opacity: how far one stroke moves the mask."
}, Et = (e, t) => Number((Math.round(e / t) * t).toFixed((String(t).split(".")[1] ?? "").length)), Dt = () => E().setState({ brushPreview: !1 });
function Ot(e) {
	let [t, n] = S.useState(null);
	return S.useEffect(() => {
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
function kt(e) {
	let [t, n] = S.useState(0);
	return S.useEffect(() => e?.onChange(() => n((e) => e + 1)), [e]), t;
}
function At() {
	let { Slider: e } = C.components, { Button: t, ProgressBar: n, Row: r, Section: i, Stack: a, TextInput: o, Toggle: s, tokens: c } = C.ui, l = C.develop.brush.defaults, u = C.develop.useParamScope(), d = C.i18n.useT(), f = u.getParams(), _ = v(f), y = te(f), b = E()(), x = C.develop.useCanvasToolHeld() ? b.tool : "none", w = se();
	kt(w);
	let ne = Ot(w), T = ne ?? [], re = S.useRef(null), [D, O] = S.useState(null);
	if (!w) return null;
	let k = w.openMask() !== null, oe = w.ownStrokes(f), A = T.find((e) => e.sky.id === y)?.sky ?? null, j = !!b.busy, M = (t) => /* @__PURE__ */ S.createElement(e, {
		key: t,
		title: d(Y[t]),
		label: d(g[t]),
		value: Et(_[t], h[t].step),
		min: h[t].min,
		max: h[t].max,
		step: h[t].step,
		defaultValue: m[t],
		onChange: (e) => u.setParams({ [p[t]]: e }),
		onCommit: () => u.commit(`${Tt}: ${ee[t]}`)
	}), N = (e) => /* @__PURE__ */ S.createElement(t, {
		key: e,
		variant: "secondary",
		size: "sm",
		active: x === e,
		title: d(Y[e]),
		onClick: () => fe(x === e ? "none" : e)
	}, d(ae[e])), P = ie(b.busy), F = P && d(P), I = /* @__PURE__ */ S.createElement(S.Fragment, null, F && /* @__PURE__ */ S.createElement(a, { gap: 4 }, /* @__PURE__ */ S.createElement("span", { style: { color: c.textSecondary } }, F), /* @__PURE__ */ S.createElement(n, {
		indeterminate: !0,
		label: F
	})), b.error && /* @__PURE__ */ S.createElement(r, {
		gap: 6,
		align: "flex-start"
	}, /* @__PURE__ */ S.createElement("span", { style: {
		color: c.textSecondary,
		flex: 1
	} }, b.error), /* @__PURE__ */ S.createElement(t, {
		variant: "ghost",
		size: "sm",
		"aria-label": d("Dismiss"),
		onClick: () => E().setState({ error: null })
	}, "✕")), y && ne && !A && /* @__PURE__ */ S.createElement("span", { style: { color: c.textSecondary } }, d("This photo's sky isn't in your library on this computer."))), L = /* @__PURE__ */ S.createElement(i, {
		title: d("Skies"),
		right: /* @__PURE__ */ S.createElement(t, {
			variant: "ghost",
			size: "sm",
			title: d(Y.add),
			disabled: j,
			onClick: () => re.current?.click()
		}, d("Add skies…"))
	}, /* @__PURE__ */ S.createElement("input", {
		ref: re,
		type: "file",
		accept: "image/jpeg,image/png,image/webp,image/avif",
		multiple: !0,
		hidden: !0,
		"aria-label": d("Add skies"),
		onChange: (e) => {
			let t = [...e.currentTarget.files ?? []];
			e.currentTarget.value = "", t.length > 0 && de(t);
		}
	}), /* @__PURE__ */ S.createElement("div", {
		role: "listbox",
		"aria-label": d("Skies"),
		style: {
			display: "grid",
			gridTemplateColumns: "repeat(3, 1fr)",
			gap: 4
		}
	}, T.map(({ sky: e, url: t }) => /* @__PURE__ */ S.createElement("button", {
		key: e.id,
		role: "option",
		"aria-selected": e.id === y,
		title: e.name,
		disabled: j,
		onClick: () => void le(e.id, e.name),
		style: {
			padding: 0,
			aspectRatio: "3 / 2",
			background: `center / cover no-repeat url("${t}")`,
			border: `2px solid ${e.id === y ? c.accent : "transparent"}`,
			borderRadius: 3,
			cursor: "pointer"
		}
	}))), A && /* @__PURE__ */ S.createElement(r, {
		gap: 6,
		style: { marginTop: 6 }
	}, /* @__PURE__ */ S.createElement(o, {
		title: d(Y.rename),
		style: {
			flex: 1,
			minWidth: 0
		},
		"aria-label": d("Sky name"),
		value: D ?? A.name,
		onChange: O,
		onBlur: () => {
			D !== null && w.library.rename(A.id, D), O(null);
		},
		onKeyDown: (e) => e.key === "Enter" && e.currentTarget.blur()
	}), /* @__PURE__ */ S.createElement(t, {
		variant: "ghost",
		size: "sm",
		title: d(Y.remove),
		onClick: () => void w.library.remove(A.id)
	}, d("Remove"))));
	return !k && !y ? /* @__PURE__ */ S.createElement(a, {
		gap: 6,
		style: { padding: 12 }
	}, /* @__PURE__ */ S.createElement(r, { gap: 6 }, /* @__PURE__ */ S.createElement(t, {
		variant: "primary",
		size: "sm",
		title: d(Y.detect),
		disabled: j,
		onClick: () => void ce()
	}, d("Detect sky"))), L, I) : /* @__PURE__ */ S.createElement(a, {
		gap: 6,
		style: { padding: 12 }
	}, !k && /* @__PURE__ */ S.createElement(r, { gap: 6 }, /* @__PURE__ */ S.createElement(t, {
		variant: "primary",
		size: "sm",
		title: d(Y.detect),
		disabled: j,
		onClick: () => void ce()
	}, d("Detect sky"))), L, y && /* @__PURE__ */ S.createElement(S.Fragment, null, M("amount"), /* @__PURE__ */ S.createElement(i, {
		title: d("Sky"),
		right: /* @__PURE__ */ S.createElement(t, {
			variant: "ghost",
			size: "sm",
			title: d(Y.noSky),
			disabled: j,
			onClick: () => void ue()
		}, d("No sky"))
	}, /* @__PURE__ */ S.createElement(a, { gap: 2 }, M("exposure"), M("scale"), M("posX"), M("posY"), /* @__PURE__ */ S.createElement(s, {
		title: d(Y.flip),
		label: d(g.flip),
		checked: _.flip > .5,
		onChange: (e) => {
			u.setParams({ [p.flip]: +!!e }), u.commit(`${Tt}: Flip`);
		}
	})))), /* @__PURE__ */ S.createElement(i, {
		title: d("Edge"),
		right: oe.length > 0 ? /* @__PURE__ */ S.createElement(t, {
			variant: "ghost",
			size: "sm",
			title: d(Y.clear),
			onClick: () => void w.paint([], `${Tt}: Clear strokes`)
		}, d("Clear")) : null
	}, /* @__PURE__ */ S.createElement(a, { gap: 2 }, M("edge"), M("feather"), M("horizonBlend"), /* @__PURE__ */ S.createElement(r, {
		gap: 6,
		wrap: !0
	}, N("addSky"), N("removeSky"), N("addWater"), N("removeWater")), x !== "none" && /* @__PURE__ */ S.createElement(S.Fragment, null, /* @__PURE__ */ S.createElement(e, {
		title: d(Y.size),
		label: d("Size"),
		value: Math.round(b.brushSize * 100),
		min: 1,
		max: 50,
		step: 1,
		defaultValue: Math.round(l.size * 100),
		onChange: (e) => E().setState({
			brushSize: e / 100,
			brushPreview: !0
		}),
		onCommit: Dt
	}), /* @__PURE__ */ S.createElement(e, {
		title: d(Y.brushFeather),
		label: d("Feather"),
		value: Math.round(b.brushFeather * 100),
		min: 0,
		max: 100,
		step: 1,
		defaultValue: Math.round(l.feather * 100),
		onChange: (e) => E().setState({
			brushFeather: e / 100,
			brushPreview: !0
		}),
		onCommit: Dt
	}), /* @__PURE__ */ S.createElement(e, {
		title: d(Y.strength),
		label: d("Opacity"),
		value: Math.round(b.brushAmount * 100),
		min: 1,
		max: 100,
		step: 1,
		defaultValue: 100,
		onChange: (e) => E().setState({ brushAmount: e / 100 })
	})), /* @__PURE__ */ S.createElement(s, {
		title: d(Y.showMask),
		label: d("Show mask"),
		checked: b.showMask,
		onChange: pe
	}))), y && /* @__PURE__ */ S.createElement(S.Fragment, null, /* @__PURE__ */ S.createElement(i, { title: d("Relight") }, /* @__PURE__ */ S.createElement(a, { gap: 2 }, M("relightBrightness"), M("relightColour"))), /* @__PURE__ */ S.createElement(i, { title: d("Reflection") }, /* @__PURE__ */ S.createElement(a, { gap: 2 }, M("reflection"), M("ripple")))), I);
}
//#endregion
//#region src/seg/store.ts
var jt = "sky-replacement", Mt = "models", Nt = "skies";
function X(e) {
	return new Promise((t, n) => {
		e.onsuccess = () => t(e.result), e.onerror = () => n(e.error ?? /* @__PURE__ */ Error("IndexedDB request failed"));
	});
}
var Pt = null;
function Ft(e) {
	return Pt ??= new Promise((t, n) => {
		let r = e.open(jt, 1);
		r.onupgradeneeded = () => {
			r.result.createObjectStore(Mt), r.result.createObjectStore(Nt);
		}, r.onsuccess = () => t(r.result), r.onerror = () => {
			Pt = null, n(r.error ?? /* @__PURE__ */ Error("IndexedDB wouldn't open"));
		};
	});
}
function It(e, t = indexedDB) {
	let n = async (n) => (await Ft(t)).transaction(e, n).objectStore(e);
	return {
		get: async (e) => await X((await n("readonly")).get(e)) ?? null,
		put: async (e, t) => void await X((await n("readwrite")).put(t, e)),
		delete: async (e) => void await X((await n("readwrite")).delete(e)),
		all: async () => await X((await n("readonly")).getAll())
	};
}
function Lt() {
	let e = /* @__PURE__ */ new Map();
	return {
		get: async (t) => e.get(t) ?? null,
		put: async (t, n) => void e.set(t, n),
		delete: async (t) => void e.delete(t),
		all: async () => [...e.values()]
	};
}
function Rt(e) {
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
}, zt = `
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
  float t = 0.5 - ${Z(De)} * edgeV / 100.0;
  float w = ${Z(Oe)} + ${Z(ke)} * featherV / 100.0;
  return smoothstep(t - w, t + w, m);
}
float srFade(float v, float hz, float blend) {
  float band = ${Z(Ae)} * hz * blend / 100.0;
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
// A place past the photo's sides or top, mirrored back where the sky image
// ends short of it.
vec2 srMirror(vec2 uv, vec4 r, float aspect) {
  float x = uv.x * aspect;
  if (x < r.x) x = 2.0 * r.x - x;
  if (x > r.x + r.z) x = 2.0 * (r.x + r.z) - x;
  return vec2(x / aspect, uv.y < r.y ? 2.0 * r.y - uv.y : uv.y);
}
vec3 srRelight(vec3 oldS, vec3 newS, float ev, float rb, float rc, float a) {
  float lo = max(srLuma(oldS), 1e-6);
  float lnRaw = max(srLuma(newS), 1e-6);
  float stops = clamp(log2(lnRaw * exp2(ev) / lo), ${Z(-4)}, ${Z(4)});
  float gB = exp2(stops * ${Z(je)} * rb * a / 100.0);
  float k = ${Z(je)} * rc * a / 100.0;
  vec3 tint = pow((max(newS, vec3(1e-6)) / lnRaw) / (max(oldS, vec3(1e-6)) / lo), vec3(k));
  return gB * tint / max(srLuma(tint), 1e-6);
}
`, Bt = `precision highp int;
${zt}`, Vt = `
vec4 srOut = vec4(1.0, 1.0, 1.0, 0.0);
vec2 srUv = vUv;
float srWl = geo.z;
if (geo.w > 0.5 && srUv.y > srWl && srMaskOk() && srSkyOk()) {
  float srWater = textureLod(mask, srUv, 0.0).g;
  if (srWater > 0.0) {
    vec4 srR = srRect(geo.x, geo.y, scale, posX, posY);
    float srSpan = ${Z(Ne)} * ripple / 100.0;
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
      vec3 srRatio = clamp(srNew * exp2(exposure) / max(srOld, vec3(1e-4)), ${Z(Me)}, ${Z(16)});
      srOut = vec4(srRatio, reflection / 100.0 * amount / 100.0 * (srSk / srSum) * srWater);
    }
  }
}
c = srOut;
`;
function Ht(e, t) {
	let n = t ? "srAt" : "srcUv";
	return `
if (srMaskOk()${t ? " && slPlaceUv.x > -100.0" : ""}) {
  vec4 srM = textureLod(mask, srcUv, 0.0);
  if (view > 0.5) {
    float srS = srEdge(srM.r, edge, feather);
    lin = mix(lin, vec3(0.1, 0.35, 1.0), 0.6 * srS);
    lin = mix(lin, vec3(0.0, 0.8, 0.4), 0.5 * srM.g * (1.0 - srS));
  } else if (amount >= 0.5 && geo.w > 0.5 && srSkyOk()) {
    float srA = amount / 100.0;
    vec4 srR = srRect(geo.x, geo.y, scale, posX, posY);${t ? "\n    vec2 srAt = srcUv;\n    if (slPlaceUv != srcUv) srAt = srMirror(slPlaceUv, srR, geo.x);" : ""}
    float srK = srEdge(srM.r, edge, feather) * srFade(${n}.y, geo.y, horizonBlend) * srA;
    vec3 srNew = srSkyAt(${n}, srR, geo.x, flip) * exp2(exposure);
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
function Ut(e) {
	let t = 0;
	for (let n = 0; n < e.length; n++) t = (t << 5) - t + e.charCodeAt(n) | 0;
	return `u_${(t >>> 0).toString(36).slice(0, 4)}_stageResult`;
}
var Wt = (e) => ({
	key: e,
	glslType: "float",
	default: m[e],
	range: {
		min: h[e].min,
		max: h[e].max,
		step: h[e].step
	},
	label: ee[e]
}), Gt = (e, t) => ({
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
}), Kt = Gt("geo", "Horizon"), qt = [
	...Object.keys(m).map(Wt),
	Kt,
	Gt("oldSky", "Photo's sky colour"),
	Gt("newSky", "New sky colour"),
	{
		key: l,
		glslType: "float",
		default: 0,
		computed: !0
	},
	{
		key: "view",
		glslType: "float",
		default: 0
	}
], Jt = [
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
function Yt(e) {
	return {
		id: o,
		name: "Sky Replacement",
		phase: "scene-linear",
		priority: 20,
		reads: "current",
		space: {
			encoding: "linear",
			primaries: "rec709"
		},
		glsl: Ht(Ut(o), e),
		helpers: zt,
		uniforms: qt,
		textures: [{
			key: u,
			kind: "dynamic",
			perPhoto: !0
		}, {
			key: "sky",
			kind: "dynamic"
		}],
		passes: [{
			channels: 4,
			glsl: Vt,
			helpers: Bt,
			iterations: {
				key: "reflection",
				max: 1
			},
			uniforms: [...Jt.map(Wt), Kt]
		}],
		dormantWhen: {
			amount: 0,
			view: 0
		},
		presetScope: "per-image",
		dataKeys: ["sky", d]
	};
}
//#endregion
//#region src/index.tsx
var Xt = `${a}.panel`, Zt = 512, Q = null, $ = [];
function Qt(e) {
	let t = () => e.stores.useDevelopStore.getState();
	return {
		photo: (t) => e.stores.useCatalogStore.getState().photos.find((e) => e.id === t),
		openPhotoId: () => t().photoId,
		inDevelop: () => e.stores.useUIStore.getState().activeModule === "develop",
		openBag: () => t().paramBag,
		setBag: (e) => t().setDynParams(e),
		commit: (e, n) => t().commitEdit(e, { detail: n }),
		sourcePixels: () => e.develop.sourcePixels(),
		savedBag: async (t) => {
			let n = await e.catalog.getEditState(t);
			return n ? n.stack[n.currentIndex]?.paramBag ?? {} : null;
		},
		photoData: (t, n) => e.develop.getPhotoData(t, n),
		putOpenPhotoData: (t, n) => e.develop.putPhotoData(t, n),
		setMaskTexture: (t, n) => e.setStageTexture(o, u, n, t),
		maskInputKey: () => e.develop.maskInputKey(),
		captureMask: async () => {
			let n = await e.develop.captureFloatFrame(t().params, {
				point: "mask",
				maxEdge: Zt
			});
			return n ? {
				data: n.data,
				width: n.width,
				height: n.height
			} : null;
		},
		network: e.network
	};
}
var $t = (e) => async (...t) => {
	try {
		return await e(...t);
	} catch (e) {
		throw e instanceof n ? Error(i(e, C.i18n.t)) : e;
	}
};
function en() {
	return typeof indexedDB > "u" ? {
		models: Lt(),
		skies: Lt()
	} : {
		models: It(Mt),
		skies: It(Nt)
	};
}
function tn(e, t) {
	return e.filter((e, n) => {
		let r = t[n];
		return e !== r && e.id === r?.id && K(e) !== K(r);
	});
}
function nn() {
	let e = C.stores.useDevelopStore.getState();
	e.setDynParams(x()), e.commitEdit("Sky Replacement reset", { detail: "Sky, sliders and strokes cleared" });
}
var rn = (e) => "registerLibraryGrouping" in e;
function an(e) {
	w(e), Q?.dispose();
	let t = en(), n = new Ct(t.skies, yt);
	Q = new gt(Qt(e), Rt(t.models), n), k(Q, wt), e.registerProcessingStage(Yt(rn(e))), e.setStageTextureProvider(o, u, $t(Q.provideMask)), e.setStageTextureProvider(o, "sky", $t(Q.provideSky)), e.registerPanel({
		id: Xt,
		title: "Sky Replacement",
		component: At,
		defaultDock: {
			module: "develop",
			direction: "right",
			width: 280
		},
		modules: ["develop"],
		onReset: nn
	}), N().catch(() => void 0);
	for (let e of $) e();
	let r = Q, a = () => void r.syncOpen(), s = () => void r.refreshValues(), c = (t) => e.dropStageTextureVariants(o, u, t), l = () => e.stores.useDevelopStore.getState().photoId, d = (e, t) => e.history !== t.history || e.historyIndex !== t.historyIndex;
	$ = [
		e.stores.useDevelopStore.subscribe((e, t) => {
			if (e.photoId !== t.photoId) return r.sourceChanged(), s();
			(e.paramBag[p.strokes] !== t.paramBag[p.strokes] || e.paramBag[p.sky] !== t.paramBag[p.sky]) && a(), d(e, t) && s();
		}),
		e.develop.onSourcePixels(() => {
			a(), s();
		}),
		e.events.onBroadcast((e) => {
			let t = e.type === "edit-update" ? e.payload.photoId : null;
			t && t !== l() && c(t);
		}),
		e.stores.useCatalogStore.subscribe((e, t) => {
			if (e.photos !== t.photos) for (let { id: n } of tn(e.photos, t.photos)) n === l() ? (r.sourceChanged(), a()) : c(n);
		}),
		e.stores.useUIStore.subscribe((e, t) => e.activeModule !== t.activeModule && a()),
		n.onChange(() => e.dropStageTextureVariants(o, "sky")),
		r.onError((e) => E().setState({ error: i(e, C.i18n.t) }))
	], s();
}
function on() {
	for (let e of $) e();
	$ = [], fe("none"), pe(!1), Q?.dispose(), Q = null, oe(), re();
}
//#endregion
export { Xt as PANEL_ID, an as activate, on as deactivate, Qt as hostFor };

//# sourceMappingURL=index.js.map