const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');

test('Command after a click or tap keeps pointer styling until keyboard navigation resumes',()=>{
  const handlers={},attrs=new Set();
  const document={
    documentElement:{toggleAttribute(name,on){if(on)attrs.add(name);else attrs.delete(name)}},
    addEventListener(type,fn){handlers[type]=fn}
  };
  vm.runInNewContext(readFileSync(require.resolve('../interaction.js'),'utf8'),{document});
  for(const pointerType of ['mouse','touch','pen']){
    for(const action of [{key:'Tab'},{key:'Tab',shiftKey:true},{key:'ArrowDown'},{key:'ArrowLeft'}]){
      handlers.pointerdown({pointerType});
      for(const modifier of [{key:'Meta'},{key:'s',metaKey:true},{key:'c',ctrlKey:true},{key:'Alt'},{key:'Shift'}]){
        handlers.keydown(modifier);
        assert.ok(attrs.has('data-dex-pointer'));
      }
      handlers.keydown(action);
      assert.ok(!attrs.has('data-dex-pointer'));
    }
  }
});
