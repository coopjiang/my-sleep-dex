/* A modifier or system shortcut can turn on :focus-visible for the last
   clicked control. Resume keyboard cues on navigation, including Shift+Tab. */
(()=>{
  const root=document.documentElement;
  document.addEventListener('pointerdown',()=>root.toggleAttribute('data-dex-pointer',true),true);
  document.addEventListener('keydown',event=>{
    if(event.metaKey||event.ctrlKey||event.altKey||
       ['Meta','Control','Alt','Shift','AltGraph','CapsLock','Fn'].includes(event.key))return;
    root.toggleAttribute('data-dex-pointer',false);
  },true);
})();
