import gsap from 'gsap';
let cleanup: (()=>void) | undefined;
function initEditorialMotion() {
 cleanup?.();
 const scope=document.querySelector('.home-editorial, .editorial-page');
 if(!scope) { cleanup=undefined; return; }
 const media=gsap.matchMedia();
 media.add('(prefers-reduced-motion: no-preference)',()=>{
  const context=gsap.context(()=>{
   const intro=scope.querySelectorAll('.home-editorial-copy > *, .editorial-hero-copy > *');
   gsap.from(intro,{y:16,opacity:0,duration:.55,stagger:.06,ease:'power2.out',clearProps:'transform,opacity'});
   const cover=scope.querySelector('.home-editorial-image, .editorial-cover');
   if(cover) gsap.from(cover,{opacity:.5,duration:.7,ease:'power2.out',clearProps:'opacity'});
  },scope);
  const observer=new IntersectionObserver(entries=>{
   entries.forEach(entry=>{
    if(!entry.isIntersecting) return;
    observer.unobserve(entry.target);
    context.add(()=>{gsap.from(entry.target,{y:14,opacity:.65,duration:.5,ease:'power2.out',clearProps:'transform,opacity'});});
   });
  },{threshold:.12});
  scope.querySelectorAll('.section-heading, .landing-photo, .history-photo, .mentoring-principles, .home-pathways, .related-grid').forEach(element=>observer.observe(element));
  return ()=>{observer.disconnect();context.revert();};
 });
 cleanup=()=>media.revert();
}
document.addEventListener('astro:before-swap',()=>{cleanup?.();cleanup=undefined;});
document.addEventListener('astro:page-load',initEditorialMotion);
initEditorialMotion();
