'use strict';
const member = (()=>{
// Preserve the existing account, catalog ID and checkout contracts.
var API_URL = "https://script.google.com/macros/s/AKfycbyWj6ngazj1spVoKGI8P0fa_2BVPS6A1XCA0cGpKwKQt9gnIU8aG1SRVl0ETENQvBikKw/exec";
var STRIPE_SINGLE = "https://buy.stripe.com/00w8wO6gD929f4L4rUf7i00";
var STRIPE_COINS8 = "https://buy.stripe.com/9B64gy48vbah5ub7E6f7i04?client_reference_id=coins-8";
var STRIPE_VIP = "https://buy.stripe.com/3cI3cu48v7Y5aOv7E6f7i05";
var CLAIM_URL = "/legacy.html#downloads";
const pad2=n=>String(n).padStart(2,'0');
var AUTH_KEY = "promptkami-auth";
var auth = null;
/* 本地 auth 只作缓存、不可信：本次打开须经后端 verify/me 确认后
   authConfirmed 才为 true，VIP/金币/已解锁集在此之前一律不生效
   （防改 localStorage 伪造解锁；离线时 fail-closed 保持上锁）。 */
var authConfirmed = false;
function loadAuth(){
  if (!API_URL) return; /* 后端未部署前不信任本地权益，防伪造 localStorage 解锁 */
  try {
    var v = JSON.parse(localStorage.getItem(AUTH_KEY) || "null");
    if (v && v.email){
      auth = { email:String(v.email), vip:!!v.vip,
        token:(v.token ? String(v.token) : null),
        coins:Math.max(0, parseInt(v.coins, 10) || 0),
        expires:(v.expires == null ? null : v.expires),
        serverCoins:(v.serverCoins == null ? null : Math.max(0, parseInt(v.serverCoins, 10) || 0)),
        unlocked:Array.isArray(v.unlocked) ? v.unlocked : [] };
    }
  } catch(e){ auth = null; }
}
function saveAuth(){
  try {
    if (auth) localStorage.setItem(AUTH_KEY, JSON.stringify(auth));
    else localStorage.removeItem(AUTH_KEY);
  } catch(e){}
}
function expiresMs(){
  if (!auth || auth.expires == null || auth.expires === "") return null;
  if (typeof auth.expires === "number")
    return auth.expires < 1e12 ? auth.expires * 1000 : auth.expires;
  var ms = Date.parse(auth.expires);
  return isNaN(ms) ? null : ms;
}
function vipActive(){
  if (!authConfirmed || !auth || !auth.vip) return false;
  var ms = expiresMs();
  return ms == null || ms > Date.now(); /* 到期日解析不了就信后端的 vip 标记 */
}
function fmtExpires(){
  var ms = expiresMs();
  if (ms == null) return auth && auth.expires ? String(auth.expires).slice(0, 10) : "";
  var d = new Date(ms);
  return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
}
/* 全部 GET：Apps Script 302 跳转后带 CORS 头，简单请求无预检 */
function apiGet(params){
  var qs = Object.keys(params).map(function(k){
    return encodeURIComponent(k) + "=" + encodeURIComponent(params[k]);
  }).join("&");
  var url = API_URL + (API_URL.indexOf("?") >= 0 ? "&" : "?") + qs;
  var opt = { method:"GET", cache:"no-store" };
  var timer = null;
  if (window.AbortController){
    var ctl = new AbortController(); opt.signal = ctl.signal;
    timer = setTimeout(function(){ ctl.abort(); }, 20000);
  }
  return fetch(url, {...opt, credentials:"omit", referrerPolicy:"no-referrer"}).then(function(r){
    if (timer) clearTimeout(timer);
    return r.text();
  }).then(function(txt){
    var data = null;
    try { data = JSON.parse(txt); } catch(e){}
    if (!data || typeof data !== "object") throw new Error("bad-response");
    if (data.ok === false || data.success === false || data.error){
      var se = new Error(String(data.error || data.message || "server-error"));
      se.server = true; /* 后端明确拒绝（区别于网络失败） */
      throw se;
    }
    return data;
  }, function(err){ if (timer) clearTimeout(timer); throw err; });
}
/* 后端字段容错：{vip,coins,expires} 嵌在 ent 里（也兼容 user/data/顶层），命名也可能略不同 */
function normEntitlement(data){
  var d = (data && (data.ent || data.user || data.data)) || data || {};
  var vip = d.vip === true || d.vip === 1 || d.vip === "true" ||
            d.isVip === true || d.is_vip === true;
  var coins = parseInt(d.coins != null ? d.coins : d.balance, 10);
  var expires = d.expires != null ? d.expires :
    (d.expiresAt != null ? d.expiresAt :
    (d.vipExpires != null ? d.vipExpires : (d.expire != null ? d.expire : null)));
  var token = d.token || d.session || d.sessionToken || null;
  return { vip:vip, coins:isNaN(coins) ? 0 : Math.max(0, coins),
           expires:expires, token:token ? String(token) : null };
}
function applyEntitlement(ent, isRefresh){
  if (!auth) return;
  authConfirmed = true; /* 只在 verify/me 成功后调用 */
  if (ent.token) auth.token = ent.token; /* 后端签发的会话 token，me 时带上校验 */
  auth.vip = ent.vip;
  auth.expires = ent.expires;
  if (isRefresh && auth.serverCoins != null)
    /* 本地余额封顶后端累计币数：改 localStorage 刷的假币确认后清掉 */
    auth.coins = Math.min(ent.coins, Math.max(0, auth.coins + (ent.coins - auth.serverCoins)));
  else auth.coins = ent.coins;
  auth.serverCoins = ent.coins;
  saveAuth();
}

const strings={
  payCtaVip: ["开通 VIP · $8.99/月","Go VIP · $8.99/mo","VIP加入 · $8.99/月","VIP 가입 · $8.99/월","Activar VIP · $8.99/mes"],
  payCtaCoin1: ["解锁本集 · $0.99","Unlock episode · $0.99","この話を解放 · $0.99","이 회차 해제 · $0.99","Desbloquear episodio · $0.99"],
  payCtaCoin8: ["买 8 币 · $4.99","Get 8 coins · $4.99","8コイン購入 · $4.99","8코인 구매 · $4.99","Comprar 8 monedas · $4.99"],
  payFineVip: ["付款后用付款邮箱登录开通 · 随时取消","Log in with your payment email to activate · Cancel anytime","支払い用メールでログインして有効化 · いつでも解約","결제 이메일로 로그인해 활성화 · 언제든 해지","Inicia sesión con tu correo de pago para activar · Cancela cuando quieras"],
  payFineCoin: ["付款后用付款邮箱登录开通 · 币不过期","Log in with your payment email to activate · Coins never expire","支払い用メールでログインして有効化 · コイン無期限","결제 이메일로 로그인해 활성화 · 코인 무기한","Inicia sesión con tu correo de pago para activar · Sin caducidad"],
  loginBtn: ["登录","Log in","ログイン","로그인","Iniciar sesión"],
  loginTitle: ["邮箱登录","Log in with email","メールでログイン","이메일 로그인","Inicia sesión con tu correo"],
  loginSub: ["输入付款时用的邮箱，我们发 6 位验证码给你。登录后 VIP / 金币自动开通。","Enter the email you paid with and we'll send a 6-digit code. VIP / coins activate right after login.","支払いに使ったメールを入力すると6桁のコードを送ります。ログイン後、VIP／コインが自動で有効になります。","결제에 쓴 이메일을 입력하면 6자리 코드를 보내드립니다. 로그인하면 VIP/코인이 자동으로 활성화됩니다.","Escribe el correo con el que pagaste y te enviamos un código de 6 dígitos. VIP / monedas se activan al iniciar sesión."],
  emailPh: ["付款邮箱","Payment email","支払い用メール","결제 이메일","Correo de pago"],
  sendCode: ["发送验证码","Send code","コードを送信","코드 보내기","Enviar código"],
  codeSub: ["验证码已发到 {email}，请查收邮箱（含垃圾邮件）。","Code sent to {email} — check your inbox (and spam).","{email} にコードを送りました。受信箱（迷惑メールも）を確認してください。","{email}(으)로 코드를 보냈어요. 받은편지함(스팸함 포함)을 확인하세요.","Código enviado a {email}: revisa tu bandeja (y spam)."],
  codePh: ["6 位验证码","6-digit code","6桁のコード","6자리 코드","Código de 6 dígitos"],
  verifyBtn: ["登录并开通","Log in & activate","ログインして有効化","로그인하고 활성화","Iniciar sesión y activar"],
  resend: ["重新发送","Resend code","コードを再送","코드 다시 보내기","Reenviar código"],
  resendIn: ["{s} 秒后可重发","Resend in {s}s","{s}秒後に再送可能","{s}초 후 재전송","Reenviar en {s}s"],
  changeEmail: ["换个邮箱","Use another email","別のメールを使う","다른 이메일 사용","Usar otro correo"],
  errEmail: ["邮箱格式不对，再检查一下","That email doesn't look right","メールアドレスの形式が正しくありません","이메일 형식이 올바르지 않아요","Ese correo no parece válido"],
  errCode: ["验证码是 6 位数字","The code is 6 digits","コードは6桁の数字です","코드는 6자리 숫자예요","El código tiene 6 dígitos"],
  errNet: ["网络不给力，稍后再试","Network hiccup — try again in a moment","通信エラーです。少し待って再試行してください","네트워크 문제예요. 잠시 후 다시 시도하세요","Problema de red: inténtalo en un momento"],
  errServer: ["没成功，再试一次","That didn't work — try again","失敗しました。もう一度お試しください","실패했어요. 다시 시도하세요","No funcionó: inténtalo de nuevo"],
  loginOk: ["登录成功","Logged in","ログイン成功","로그인 성공","Sesión iniciada"],
  accountTitle: ["我的账号","My account","マイアカウント","내 계정","Mi cuenta"],
  vipUntil: ["VIP 有效期至 {date}","VIP until {date}","VIP有効期限 {date}","VIP 유효기간 {date}까지","VIP hasta {date}"],
  coinsBal: ["金币余额 {coins} 币","Balance: {coins} coins","コイン残高 {coins}コイン","코인 잔액 {coins}코인","Saldo: {coins} monedas"],
  notVip: ["还没开通 VIP","VIP not active yet","VIPはまだ有効ではありません","아직 VIP가 아니에요","VIP aún no activo"],
  logout: ["退出登录","Log out","ログアウト","로그아웃","Cerrar sesión"],
  loggedOut: ["已退出登录","Logged out","ログアウトしました","로그아웃했어요","Sesión cerrada"],
  refreshBtn: ["刷新权益","Refresh access","特典を更新","혜택 새로고침","Actualizar acceso"],
  refreshed: ["权益已刷新","Access refreshed","特典を更新しました","혜택을 새로고침했어요","Acceso actualizado"],
  payLogin: ["已付款？用付款邮箱登录解锁","Already paid? Log in with your payment email","支払い済み？支払い用メールでログイン","이미 결제하셨나요? 결제 이메일로 로그인","¿Ya pagaste? Inicia sesión con tu correo de pago"],
  coinUnlockBtn: ["用 1 币解锁本集 · 余额 {coins} 币","Unlock with 1 coin · {coins} left","1コインで解放 · 残高{coins}コイン","1코인으로 해제 · 잔액 {coins}코인","Desbloquear con 1 moneda · quedan {coins}"],
  toastCoinUnlocked: ["已解锁本集 · 余额 {coins} 币","Unlocked · {coins} coins left","解放しました · 残高{coins}コイン","해제했어요 · 잔액 {coins}코인","Desbloqueado · quedan {coins} monedas"],
  promptDlCta: ["去下载提示词包","Download prompt packs","パックをダウンロード","팩 다운로드하기","Descargar los packs"]
};
const tr=(k,values={})=>L(...strings[k]).replace(/\{(\w+)\}/g,(_,name)=>String(values[name]??''));
const label=()=>tr(auth?'accountTitle':'loginBtn');
const entitled=id=>vipActive()||!!(authConfirmed&&auth&&id&&auth.unlocked.includes(id));
const link=(href,caption,style='pk-option')=>'<a target="_blank" rel="noopener noreferrer" class="'+style+'" href="'+esc(href)+'">'+esc(caption)+' ↗</a>';
const downloads=()=>link(CLAIM_URL,tr('promptDlCta'),'cta');
const action=(id,caption,style='pk-option')=>b('member-'+id,esc(caption),'',style);
const dialog=(title,html,kind)=>modal(esc(title),'<div class="pk-member" data-view="'+kind+'">'+html+'</div>');
let email='',resendAt=0,refreshId=0;
const visible=kind=>sheet.open&&sheet.querySelector('.pk-member[data-view="'+kind+'"]');
const currentPaidId=()=>tab==='watch'&&active&&locked(active.i,active.d)&&/^[\w-]{11}$/.test(active.item[0])?active.item[0]:'';
function balance(){
 if(!authConfirmed||!auth)return '';
 const date=fmtExpires();
 const status=vipActive()?(date?tr('vipUntil',{date}):'VIP'):tr('notVip');
 return '<div class="pk-balance">'+ico('crown',22)+'<span>'+esc(status)+'</span><b>'+esc(tr('coinsBal',{coins:auth.coins}))+'</b></div>'
}
function plans(){
 const id=currentPaidId();
 const pay=id?link(STRIPE_SINGLE+'?client_reference_id='+encodeURIComponent(id),tr('payCtaCoin1')):'';
 const spend=id&&authConfirmed&&auth&&auth.coins>0?action('coin',tr('coinUnlockBtn',{coins:auth.coins}),'cta'):'';
 const intro=id?'<p>'+esc(L(...active.d.n))+' · '+esc(ep(active.d,active.i))+'</p>':'';
 const offer=vipActive()?downloads():'<div class="vip">'+ico('crown',24)+'<p>'+esc(t('vip'))+'</p>'+link(STRIPE_VIP,tr('payCtaVip'),'cta')+'</div>';
 dialog(t('plans'),intro+balance()+spend+offer+pay+link(STRIPE_COINS8,tr('payCtaCoin8'))+
   '<small>Stripe · '+esc(tr(vipActive()?'payFineCoin':'payFineVip'))+'</small>'+
   action('account',auth?tr('accountTitle'):tr('payLogin'),'pk-light'),'plans');
 if(id)visible('plans').dataset.episode=id
}
function account(){
 if(!auth)return login(false);
 dialog(tr('accountTitle'),'<p>'+esc(auth.email)+'</p>'+balance()+(vipActive()?downloads():'')+
   action('refresh',tr('refreshBtn'))+action('plans',t('plans'))+action('logout',tr('logout'),'pk-light'),'account')
}
function changed(){
 membershipChanged();
 if(visible('account'))account();
 else if(visible('plans')){
  if(visible('plans').dataset.episode&&!currentPaidId())close();
  else plans()
 }
}
async function refresh(manual=false){
 if(!auth)return;
 const turn=++refreshId,params={action:'me',email:auth.email};
 if(auth.token)params.token=auth.token;
 let payload;
 try{payload=await apiGet(params)}
 catch(err){
  if(turn!==refreshId)return;
  if(err.server){auth=null;authConfirmed=false;saveAuth();changed()}
  if(manual)toast(tr(err.server?'errServer':'errNet'));
  return
 }
 if(turn!==refreshId||auth?.email!==params.email)return;
 applyEntitlement(normEntitlement(payload),true);
 changed();
 if(manual)toast(tr('refreshed'))
}
function login(codeStep){
 const text=codeStep?tr('codeSub',{email}):tr('loginSub');
 const attrs=codeStep?'id="loginCode" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6"':
   'id="loginEmail" type="email" inputmode="email" autocomplete="email" autocapitalize="none" spellcheck="false" value="'+esc(email)+'"';
 const ph=esc(tr(codeStep?'codePh':'emailPh'));
 dialog(tr('loginTitle'),'<p>'+esc(text)+'</p><form id="loginForm" novalidate><input '+attrs+' placeholder="'+ph+
  '" aria-label="'+ph+'"><span role="alert"></span><button type="submit" class="cta">'+esc(tr(codeStep?'verifyBtn':'sendCode'))+'</button></form>'+
  (codeStep?'<div class="pk-actions">'+action('resend',tr('resend'),'pk-light')+action('change',tr('changeEmail'),'pk-light')+'</div>':''),'login');
 const form=sheet.querySelector('#loginForm'),field=form.querySelector('input');
 form.onsubmit=e=>{e.preventDefault();requestCode(codeStep)};
 field.focus({preventScroll:true});
 if(codeStep){
  const resend=sheet.querySelector('[data-a="member-resend"]');
  function tick(){
   if(!sheet.open||!resend.isConnected)return;
   const s=Math.ceil((resendAt-Date.now())/1000);
   resend.disabled=s>0||!!form.dataset.busy;
   resend.textContent=s>0?tr('resendIn',{s}):tr('resend');
   if(s>0)setTimeout(tick,1000)
  }
  tick()
 }
}
async function requestCode(verify,resend=false){
 const form=sheet.querySelector('#loginForm');
 if(!form||form.dataset.busy||!visible('login')||resend&&Date.now()<resendAt)return;
 const field=form.querySelector('input'),value=field.value.trim(),error=form.querySelector('[role=alert]');
 if(verify&&!/^\d{6}$/.test(value)){error.textContent=tr('errCode');return}
 if(!verify&&!resend){
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)){error.textContent=tr('errEmail');return}
  email=value.toLowerCase()
 }
 const controls=sheet.querySelectorAll('.pk-member button,.pk-member input');
 form.dataset.busy='1';error.textContent='';controls.forEach(el=>el.disabled=true);
 let payload;
 try{
  payload=await apiGet(verify?{action:'verify',email,code:value}:{action:'sendCode',email})
 }catch(err){
  error.textContent=tr(err.server?'errServer':'errNet');return
 }finally{
  delete form.dataset.busy;
  controls.forEach(el=>el.disabled=false);
  const retry=sheet.querySelector('[data-a="member-resend"]');
  if(retry&&Date.now()<resendAt)retry.disabled=true
 }
 if(!form.isConnected||!sheet.open)return;
 if(!verify){resendAt=Date.now()+60000;login(true);return}
 refreshId++;
 auth={email,token:null,coins:0,serverCoins:null,vip:false,expires:null,unlocked:[]};
 applyEntitlement(normEntitlement(payload),false);
 email='';field.value='';
 metric('login','');
 close();changed();toast(tr('loginOk'));
 if(currentPaidId())plans();
 else if(tab==='me')account()
}
function handle(actionName){
 switch(actionName){
  case 'member-account':return account();
  case 'member-plans':return plans();
  case 'member-refresh':return refresh(true);
  case 'member-resend':return requestCode(false,true);
  case 'member-change':return login(false);
  case 'member-logout':
   refreshId++;auth=null;authConfirmed=false;email='';saveAuth();close();changed();toast(tr('loggedOut'));return;
  case 'member-coin':{
   const id=currentPaidId();
   if(!id||visible('plans')?.dataset.episode!==id||!authConfirmed||!auth||auth.coins<1||entitled(id))return;
   auth.coins--;auth.unlocked.push(id);saveAuth();
   close();changed();toast(tr('toastCoinUnlocked',{coins:auth.coins}));return
  }
 }
}
function init(){
 loadAuth();
 return refresh()
}
return {init,account,plans,entitled,label,handle};
})();
