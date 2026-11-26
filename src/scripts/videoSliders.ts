function initVideoSliders() {
  document.querySelectorAll<HTMLElement>('[data-video-slider]').forEach(slider=>{
    if(slider.dataset.bound)return;
    slider.dataset.bound='true';
    // YouTube may omit HD artwork or return a tiny placeholder for some uploads.
    slider.querySelectorAll<HTMLImageElement>('[data-video-thumbnail]').forEach(image=>{
      const sizes=['maxresdefault','sddefault','hqdefault'];
      let size=0;
      const fallback=()=>{
        if(size>=sizes.length-1)return;
        size+=1;
        image.src=`https://i.ytimg.com/vi/${image.dataset.thumbnailId}/${sizes[size]}.jpg`;
      };
      image.addEventListener('error',fallback);
      image.addEventListener('load',()=>{if(image.naturalWidth<=120)fallback();});
      if(image.complete && image.naturalWidth<=120)fallback();
    });
    const track=slider.querySelector<HTMLElement>('[data-video-track]')!;
    const cards=Array.from(track.querySelectorAll<HTMLElement>('[data-video-card]'));
    const prev=slider.querySelector<HTMLButtonElement>('[data-video-prev]')!;
    const next=slider.querySelector<HTMLButtonElement>('[data-video-next]')!;
    const count=slider.querySelector<HTMLElement>('[data-video-count]')!;
    slider.querySelector<HTMLElement>('[data-video-controls]')!.hidden=cards.length<2;
    let current=0;
    const update=()=>{
      const atEnd=track.scrollLeft>=track.scrollWidth-track.clientWidth-3;
      current=atEnd?cards.length-1:cards.reduce((best,card,i)=>Math.abs(card.offsetLeft-track.scrollLeft)<Math.abs(cards[best].offsetLeft-track.scrollLeft)?i:best,0);
      prev.disabled=current===0;next.disabled=atEnd;
      count.textContent=`Video ${current+1} de ${cards.length}`;
      // Unload players outside the viewport to prevent audio from hidden slides.
      cards.forEach(card=>{
        if(card.offsetLeft+card.offsetWidth<=track.scrollLeft+8 || card.offsetLeft>=track.scrollLeft+track.clientWidth-8){
          card.querySelector('iframe')?.remove();
          const link=card.querySelector<HTMLElement>('[data-video-play]');if(link)link.hidden=false;
        }
      });
    };
    const move=(step:number)=>track.scrollTo({left:cards[Math.max(0,Math.min(cards.length-1,current+step))].offsetLeft,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
    prev.addEventListener('click',()=>move(-1));next.addEventListener('click',()=>move(1));
    track.addEventListener('scroll',update,{passive:true});
    track.addEventListener('keydown',event=>{
      if(event.target!==track)return;
      if(event.key==='ArrowRight'||event.key==='ArrowLeft'){event.preventDefault();move(event.key==='ArrowRight'?1:-1);}
    });
    slider.querySelectorAll<HTMLAnchorElement>('[data-video-play]').forEach(link=>link.addEventListener('click',event=>{
      if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
      event.preventDefault();
      document.querySelectorAll('[data-video-player] iframe').forEach(frame=>{const old=frame.parentElement?.querySelector<HTMLElement>('[data-video-play]');frame.remove();if(old)old.hidden=false;});
      const player=link.parentElement!;
      const frame=document.createElement('iframe');
      frame.src=`https://www.youtube-nocookie.com/embed/${player.dataset.videoId}?autoplay=1&rel=0`;
      frame.title=player.dataset.videoTitle||'Video de Alianza Vida Abundante';
      frame.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';frame.allowFullscreen=true;
      frame.referrerPolicy='strict-origin-when-cross-origin';
      frame.className='absolute inset-0 h-full w-full border-0';
      link.hidden=true;player.append(frame);frame.focus();
    }));
    const resize = new ResizeObserver(update);
    resize.observe(track);
    document.addEventListener('astro:before-swap',()=>resize.disconnect(),{once:true});
    update();
  });
}
initVideoSliders();
document.addEventListener('astro:page-load',initVideoSliders);
