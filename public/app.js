(() => {
 const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
 $('#year').textContent=new Date().getFullYear();
 const menu=$('.menu-toggle'); menu?.addEventListener('click',()=>$('.site-header').classList.toggle('menu-open'));
 const type=$('#quickType'),budget=$('#quickBudget');
 $('#searchVehicles')?.addEventListener('click',()=>{const f=$('#leadForm');if(type.value)f.elements.vehicleType.value=type.value;if(budget.value)f.elements.budget.value=budget.value;});
 $$('.category-link').forEach(b=>b.addEventListener('click',()=>{type.value=b.dataset.type;$('#leadForm').elements.vehicleType.value=b.dataset.type;location.hash='#qualification';}));
 const form=$('#leadForm'); if(!form)return;
 const visitorKey='cz_visitor_id'; let visitorId=sessionStorage.getItem(visitorKey); if(!visitorId){visitorId=crypto.randomUUID();sessionStorage.setItem(visitorKey,visitorId)}
 const sendEvent=(event,progress=0)=>{const selected=form.elements.vehicleType?.value||'';fetch('/api/',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'event',visitorId,event,progress,vehicleInterest:selected})}).catch(()=>{});};
 sendEvent('page_view'); let current=1,started=false,abandonTimer;
 const showStep=n=>{current=n;$$('.form-step',form).forEach(s=>s.classList.toggle('active',Number(s.dataset.step)===n));$('#stepLabel').textContent=`STEP ${n} OF 3`;$('#progressBar').style.width=`${n/3*100}%`;$('#formMessage').textContent='';};
 const validStep=()=>{const step=$(`.form-step[data-step="${current}"]`,form);for(const el of $$('input,select,textarea',step)){if(el.type==='radio'){if(!step.querySelector(`[name="${el.name}"]:checked`)){el.focus();return false}}else if(el.required&&!el.checkValidity()){el.reportValidity();return false}}return true};
 form.addEventListener('focusin',()=>{if(!started){started=true;sendEvent('form_started',8)}clearTimeout(abandonTimer)});
 form.addEventListener('input',()=>{clearTimeout(abandonTimer);abandonTimer=setTimeout(()=>sendEvent('form_step',Math.round((current-1)*33+12)),1200)});
 $$('.next-step',form).forEach(b=>b.addEventListener('click',()=>{if(!validStep())return;sendEvent('form_step',Math.round(current/3*90));showStep(Math.min(3,current+1))}));
 $$('.back-step',form).forEach(b=>b.addEventListener('click',()=>showStep(Math.max(1,current-1))));
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&started&&current<3)sendEvent('form_abandoned',Math.round((current-1)*33+10))});
 form.addEventListener('submit',async e=>{
  e.preventDefault();
  if(!validStep())return;
  const btn=$('#submitBtn'),msg=$('#formMessage');
  // Open the WhatsApp tab synchronously during the user's click. Browsers often
  // block window.open() when it is called only after an awaited network request.
  const waTab=window.open('about:blank','_blank');
  btn.disabled=true;btn.textContent='Submitting your enquiry…';msg.textContent='';
  const fd=new FormData(form);const data=Object.fromEntries(fd.entries());
  delete data.contactConsent;delete data.marketingConsent;
  try{
    const res=await fetch('/api/',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'submit',visitorId,form:data})});
    let result={};try{result=await res.json()}catch{}
    if(!res.ok)throw new Error(result.error||`Unable to submit your enquiry (server error ${res.status}).`);
    if(!result.whatsappUrl)throw new Error('Your enquiry was saved, but the WhatsApp link was not returned. Please contact CarZone directly.');
    sendEvent('submitted',100);
    msg.style.color='#187342';
    msg.textContent='Your enquiry has been saved. WhatsApp is opening. Please press Send in WhatsApp to deliver your enquiry to CarZone.';
    if(waTab&&!waTab.closed){waTab.location.href=result.whatsappUrl;}
    else {msg.textContent+=' If WhatsApp does not open, use the direct WhatsApp link below.';let link=document.createElement('a');link.href=result.whatsappUrl;link.target='_blank';link.rel='noopener';link.textContent='Open WhatsApp to send your enquiry';link.className='whatsapp-submit-fallback';msg.append(document.createElement('br'),link);}
    form.reset();showStep(1);started=false;
  }catch(err){if(waTab&&!waTab.closed)waTab.close();msg.style.color='#a02d2d';msg.textContent=err.message+' Please try again or WhatsApp CarZone directly on 063 069 7050.';}
  finally{btn.disabled=false;btn.textContent='Send enquiry on WhatsApp ↗';}
});
 window.addEventListener('beforeunload',()=>{if(started)sendEvent('form_abandoned',Math.round((current-1)*33+10))});
})();
