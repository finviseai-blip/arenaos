async function feePage(){
 // A provider redirect is never proof of payment.
 history.replaceState(null,'',location.pathname)
 const {fees,enabled}=await api('/fees')
 const due=fees.filter(f=>f.state!=='paid')
 main.innerHTML='<section class="fees"><h1>Pay Fee</h1><p>'+
  (due.length?'Fees from your accepted selection letters. If you paid offline, confirm with your host before paying again.':'No fees due. Accepted letters with a fee will appear here.')+
  '</p>'+(due.length&&!enabled?'<p role="status">Online payment is awaiting merchant setup. Your selection is already accepted.</p>':'')+'</section>'
 for(const f of fees){
  const card=document.createElement('article')
  card.className='fee-card'
  const paid=f.state==='paid'
  card.innerHTML=`<div class="d-flex align-items-center justify-content-between"><span class="ls ${paid?'Accepted':'Pending'}">${paid?'Paid':'Fee due'}</span><strong>${money(f.fee)}</strong></div>
   <h2>${esc(f.tournament)}</h2><p>${esc(f.player)} · ${esc(f.team)}</p>
   <small>${esc(f.federation)} · Ref. ${esc(f.reference)}</small>
   ${paid?'<p class="mt-3">'+esc(date(f.paid_at))+' · '+esc(f.receipt)+'</p>':'<div data-checkout></div><div role="status"></div>'}`
  $('.fees').append(card)
  if(!paid&&enabled)feeCheckout(card,f,due.length===1||f.state==='active')
 }
}
function feeCheckout(card,f,open){
 const box=card.querySelector('[data-checkout]'),msg=card.querySelector('[role=status]')
 let busy=false,poll
 function start(){
  clearInterval(poll)
  box.innerHTML='<button class="btn gold mt-3" data-action="start">Show Razorpay QR · '+money(f.fee)+'</button>'
 }
 async function run(action){
  if(busy)return
  busy=true
  box.querySelectorAll('button').forEach(b=>b.disabled=true)
  try{
   const result=await api('/fees/'+f.id,'POST',{action,expected:f.version})
   if(result.state==='paid'){clearInterval(poll);location.reload();return}
   if(result.state!=='active'){
    start()
    msg.textContent='Checkout closed. You can start again.'
    return
   }
   msg.textContent='Awaiting payment confirmation…'
   if(!result.qr)return
   box.innerHTML=`<hr><p>Scan with your phone camera to open Razorpay checkout.</p>
    <img alt="Razorpay checkout for ${money(f.fee)}" src="${esc(result.qr)}">
    <a class="btn gold" rel="noopener noreferrer" href="${esc(result.url)}">Pay ${money(f.fee)} on Razorpay</a>
    <button class="btn" data-action="check">Check payment</button>
    <button class="btn" data-action="cancel">Cancel checkout</button>
    <div><small>If payment failed, retry using the same link. If debited, check payment before retrying.</small></div>`
   clearInterval(poll)
   poll=setInterval(()=>{if(card.isConnected&&!document.hidden)run('check')},12000)
  }catch(e){msg.textContent=e.message}
  finally{busy=false;box.querySelectorAll('button').forEach(b=>b.disabled=false)}
 }
 box.onclick=e=>{if(e.target.dataset.action)run(e.target.dataset.action)}
 start()
 if(open)run('start')
}
