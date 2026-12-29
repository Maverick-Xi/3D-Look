// Local adaptation for the Emscripten bindings in occt-import-js 0.0.23.
// Upstream loader and this adaptation: LGPL-2.1, see licenses/occt-import-js.txt.
// Use closures instead of the string-generating JS invocation paths. The OCCT
// WASM binary is unchanged. An alternative loader built with DYNAMIC_EXECUTION=0
// needs no adaptation and may be substituted via OCCT_DIST.
export function bindingClosures(source){
  if(!source.includes('newFunc(Function,'))return source
  const replace=(start,end,body)=>{
    const a=source.indexOf(start),b=source.indexOf(end,a)
    if(a<0||b<=a)throw Error('Unexpected OCCT loader. Use a CSP-compatible loader.')
    source=source.slice(0,a)+body+source.slice(b)
  }
  replace('function newFunc(constructor,argumentList)', 'var ensureOverloadTable=',`
    function craftInvokerFunction(humanName,types,cls,call,fn,async){
      const method=types[1]!==null&&cls!==null;
      const stack=usesDestructorStack(types);
      if(async)throw new Error("Asynchronous bindings not enabled");
      return createNamedFunction(humanName,function(...args){
        const dtors=stack?[]:null, argv=[fn], first=method?1:2;
        for(let k=first;k<types.length;k++){
          argv.push(types[k].toWireType(dtors,k===1?this:args[k-2]));
        }
        const rv=call(...argv);
        if(stack)runDestructors(dtors);
        else for(let k=first;k<types.length;k++){
          if(types[k].destructorFunction)types[k].destructorFunction(argv[k-first+1]);
        }
        if(types[0].name!=="void")return types[0].fromWireType(rv);
      });
    }
  `)
  replace('var __emval_get_method_caller=', 'var __emval_get_property=',`
    var __emval_get_method_caller=(count,pointer,kind)=>{
      const types=emval_lookupTypes(count,pointer);
      const ret=types.shift();
      return emval_addMethodCaller((obj,fn,dtors,ptr)=>{
        const args=[];
        for(const t of types){
          args.push(t.readValueFromPointer(ptr));
          ptr+=t.argPackAdvance;
        }
        const result=kind===1?Reflect.construct(fn,args):fn.apply(obj,args);
        if(!ret.isVoid)return emval_returnValue(ret,dtors,result);
      });
    };
  `)
  return source
}
