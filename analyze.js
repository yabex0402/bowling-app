'use strict';
/* ボウリング分析の計算部分。画面とは別に動く（Web Worker）。 */
const FAR_FT=58,PIN_FT=59.4;                       // ガイド線の奥側 / 1番ピンに当たる位置（ファウルラインからのフィート）
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const median=a=>{const b=Float64Array.from(a).sort(),n=b.length;return n?(b[(n-1)>>1]+b[n>>1])/2:0};

/* 4点の対応から変換式を作る */
function homography(src,dst){
  const A=[];for(let i=0;i<4;i++){const[x,y]=src[i],[u,v]=dst[i];A.push([x,y,1,0,0,0,-u*x,-u*y,u],[0,0,0,x,y,1,-v*x,-v*y,v])}
  for(let c=0;c<8;c++){let p=c;for(let r=c+1;r<8;r++)if(Math.abs(A[r][c])>Math.abs(A[p][c]))p=r;[A[c],A[p]]=[A[p],A[c]];if(Math.abs(A[c][c])<1e-12)return null;
    for(let r=0;r<8;r++)if(r!==c){const k=A[r][c]/A[c][c];for(let j=c;j<9;j++)A[r][j]-=k*A[c][j]}}
  const h=A.map((r,i)=>r[8]/r[i]);
  return(x,y)=>{const w=h[6]*x+h[7]*y+1;return[(h[0]*x+h[1]*y+h[2])/w,(h[3]*x+h[4]*y+h[5])/w]};
}

/* 重み付き最小二乗（deg次式） */
function polyfit(t,v,w,deg){
  const n=deg+1,M=Array.from({length:n},()=>new Float64Array(n+1));
  for(let i=0;i<t.length;i++){const p=[1];for(let k=1;k<2*n;k++)p.push(p[k-1]*t[i]);for(let r=0;r<n;r++){for(let c=0;c<n;c++)M[r][c]+=w[i]*p[r+c];M[r][n]+=w[i]*p[r]*v[i]}}
  for(let c=0;c<n;c++){let p=c;for(let r=c+1;r<n;r++)if(Math.abs(M[r][c])>Math.abs(M[p][c]))p=r;[M[c],M[p]]=[M[p],M[c]];if(Math.abs(M[c][c])<1e-12)return null;
    for(let r=0;r<n;r++)if(r!==c){const k=M[r][c]/M[c][c];for(let j=c;j<=n;j++)M[r][j]-=k*M[c][j]}}
  return M.map((r,i)=>r[n]/r[i]);
}
const poly=(q,t)=>q.reduceRight((s,c)=>s*t+c,0);

/* ---------- 重い計算の部品（calc.c を変換したもの）。使えない端末では、下の普通の計算を使う ---------- */
const CALC='AGFzbQEAAAABPgZgAAF/YAV/f39/fwBgBH9/f38AYAx/f39/f39/f39/f38AYAd/f39/f39/AX9gDX9/f39/f39/f39/f38AAwcGAAECAwQFBQQBAIAEBggBfwFBgIgECwcyBwZtZW1vcnkCAARiYXNlAAAEY29udgABA21lZAACBGRpZmYAAwRzY2FuAAQDeXV2AAUKu0wGCABBgIiEgAALiA0GAn8EewJ/B3sFfwF8AkAgAiABbCIFQQFIDQBBACEGAkAgBUEQSQ0AAkAgACAFQQJ0akF/aiADTQ0AIAMgBWogAEsNAQv9DAwAAAANAAAADgAAAA8AAAAhB/0MCAAAAAkAAAAKAAAACwAAACEI/QwEAAAABQAAAAYAAAAHAAAAIQn9DAAAAAABAAAAAgAAAAMAAAAhCiAFQfD///8HcSIGIQsgAyEMA0AgDCAAIAlBAv2rASIN/QwBAAAAAQAAAAEAAAABAAAAIg79UCIP/RsDaiAAIA/9GwJqIAAgD/0bAWogACAP/RsAaiAAIApBAv2rASIPIA79UCIQ/RsDaiAAIBD9GwJqIAAgEP0bAWogACAQ/RsAav0HAAD9VAAAAf1UAAAC/VQAAAP9VAAABP1UAAAF/VQAAAb9VAAAB/2JAf0MlgCWAJYAlgCWAJYAlgCWACIR/ZUBIAAgDf0bA2ogACAN/RsCaiAAIA39GwFqIAAgDf0bAGogACAP/RsDaiAAIA/9GwJqIAAgD/0bAWogACAP/RsAav0HAAD9VAAAAf1UAAAC/VQAAAP9VAAABP1UAAAF/VQAAAb9VAAAB/2JAf0MTQBNAE0ATQBNAE0ATQBNACIS/ZUB/Y4BIAAgDf0MAgAAAAIAAAACAAAAAgAAACIQ/VAiDf0bA2ogACAN/RsCaiAAIA39GwFqIAAgDf0bAGogACAPIBD9UCIN/RsDaiAAIA39GwJqIAAgDf0bAWogACAN/RsAav0HAAD9VAAAAf1UAAAC/VQAAAP9VAAABP1UAAAF/VQAAAb9VAAAB/2JAf0MHQAdAB0AHQAdAB0AHQAdACIT/ZUB/Y4BQQj9jQEgACAHQQL9qwEiDSAO/VAiD/0bA2ogACAP/RsCaiAAIA/9GwFqIAAgD/0bAGogACAIQQL9qwEiDyAO/VAiDv0bA2ogACAO/RsCaiAAIA79GwFqIAAgDv0bAGr9BwAA/VQAAAH9VAAAAv1UAAAD/VQAAAT9VAAABf1UAAAG/VQAAAf9iQEgEf2VASAAIA39GwNqIAAgDf0bAmogACAN/RsBaiAAIA39GwBqIAAgD/0bA2ogACAP/RsCaiAAIA/9GwFqIAAgD/0bAGr9BwAA/VQAAAH9VAAAAv1UAAAD/VQAAAT9VAAABf1UAAAG/VQAAAf9iQEgEv2VAf2OASAAIA0gEP1QIg39GwNqIAAgDf0bAmogACAN/RsBaiAAIA39GwBqIAAgDyAQ/VAiDf0bA2ogACAN/RsCaiAAIA39GwFqIAAgDf0bAGr9BwAA/VQAAAH9VAAAAv1UAAAD/VQAAAT9VAAABf1UAAAG/VQAAAf9iQEgE/2VAf2OAUEI/Y0B/Wb9CwAAIAr9DBAAAAAQAAAAEAAAABAAAAAiDf2uASEKIAxBEGohDCAJIA39rgEhCSAIIA39rgEhCCAHIA39rgEhByALQXBqIgsNAAsgBSAGRg0BCyADIAZqIQsgBSAGayEFIAAgBkECdGohDANAIAsgDEEBai0AAEGWAWwgDC0AAEHNAGxqIAxBAmotAABBHWxqQQh2OgAAIAxBBGohDCALQQFqIQsgBUF/aiIFDQALCwJAIAJBAXUiFEEBSA0AIAFBAXUiFUEBSA0AIAFBAnQhFiABQQN0IRdBACEFQQAhGANAIAAhDCAVIQEDQAJAAkBEAAAAAAAAAABEAAAAAADgb0AgDEEEai0AACAMLQAAaiAMIBZqIgstAABqIAtBBGotAABqIgIgDEEFai0AACAMQQFqLQAAaiALQQFqLQAAaiALQQVqLQAAakGWAWwgAkHNAGxqIAxBBmotAAAgDEECai0AAGogC0ECai0AAGogC0EGai0AAGoiC0EdbGpBCHYiAmu3RGIQWDm0yMY/okQAAAAAAABgQKAiGSAZRAAAAAAA4G9AZBsgGUQAAAAAAAAAAGMbIhmZRAAAAAAAAOBBY0UNACAZqiEGDAELQYCAgIB4IQYLIAQgBWoiA0EBaiAGOgAAAkACQEQAAAAAAAAAAEQAAAAAAOBvQCALIAJrt0Q/NV66SQzCP6JEAAAAAAAAYECgIhkgGUQAAAAAAOBvQGQbIBlEAAAAAAAAAABjGyIZmUQAAAAAAADgQWNFDQAgGaohCwwBC0GAgICAeCELCyADIAs6AAAgDEEIaiEMIAVBAmohBSABQX9qIgENAAsgACAXaiEAIBhBAWoiGCAURw0ACwsL9gsDEH8CewV/I4CAgIAAQZAEayIEJICAgIAAAkAgAkEBSA0AIARBEGogAUEBdSIFQQR0aiEGAkAgBUF/Sg0AIAMhBSACIQdBACEBA0ACQAJAIAIgAWsiCEEPSg0AIAQgBv0ABAD9CwQAIAhBAEwNAUEAIQgCQCAHQRBJDQAgB0FwcSEJIAdBcHEhCCAEIQogBSELA0AgCyAK/QAEAP0LAAAgC0EQaiELIApBEGohCiAJQXBqIgkNAAsgByAIRg0CCwNAIAUgCGogBCAIai0AADoAACAHIAhBAWoiCEcNAAwCCwsgAyABaiAG/QAEAP0LAAALIAVBEGohBSAHQXBqIQcgAUEQaiIBIAJIDQAMAgsLIAFBf2ohCUEAIQwCQCABQQBKDQAgBEEQaiAJQQR0aiENIARBEGogAUF+aiIOQQR0aiEPIARBEGpBYGohECADIREgAiESA0AgEkFwcSETQQAhCANAAkAgCSAIIgdMDQAgCSEKIAEhCwJAIAkgB2tBAXFFDQAgDyAP/QAEACIUIA39AAQAIhX9d/0LBAAgDSAUIBX9ef0LBAAgDiEKIAkhCwsgDiAHRg0AIBAgCkEEdGohCANAIAtBBHQgBEEQampBYGoiCyAL/QAEACIUIAhBIGoiC/0ABAAiFf13/QsEACALIBQgFf15/QsEACAIIAj9AAQAIhQgCEEQaiIL/QAEACIV/Xf9CwQAIAsgFCAV/Xn9CwQAIAhBYGohCCAKQX9qIQsgCkF+aiIKIAdKDQALCyAHQQFqIQggByAFRw0ACwJAAkAgAiAMayIIQQ9MDQAgAyAMaiAG/QAEAP0LAAAMAQsgBCAG/QAEAP0LBAAgCEEBSA0AQQAhCAJAIBJBEEkNACASQXBxIQggBCEKIBEhCwNAIAsgCv0ABAD9CwAAIAtBEGohCyAKQRBqIQogE0FwaiITDQALIBIgCEYNAQsDQCARIAhqIAQgCGotAAA6AAAgEiAIQQFqIghHDQALCyARQRBqIREgEkFwaiESIAxBEGoiDCACSA0ADAILCyACQQF0IQ0gAkECdCEPIAJBA2whEiABQfz///8HcSETIAFBA3EhFiAEQRBqIAlBBHRqIREgBEEQaiABQX5qIg5BBHRqIRAgBEEQakFgaiEXIAMhGCACIQxBACEZA0BBACELAkAgAUEESQ0AQQAhCyAEQRBqIQggACEKA0AgCCAK/QAAAP0LBAAgCEEQaiAKIAJq/QAAAP0LBAAgCEEgaiAKIA1q/QAAAP0LBAAgCEEwaiAKIBJq/QAAAP0LBAAgCEHAAGohCCAKIA9qIQogEyALQQRqIgtHDQALCwJAIBZFDQAgACACIAtsaiEIIARBEGogC0EEdGohCiAWIQsDQCAKIAj9AAAA/QsEACAIIAJqIQggCkEQaiEKIAtBf2oiCw0ACwsgDEFwcSEaQQAhCANAAkAgCSAIIgdMDQAgCSEKIAEhCwJAIAkgB2tBAXFFDQAgECAQ/QAEACIUIBH9AAQAIhX9d/0LBAAgESAUIBX9ef0LBAAgDiEKIAkhCwsgDiAHRg0AIBcgCkEEdGohCANAIAtBBHQgBEEQampBYGoiCyAL/QAEACIUIAhBIGoiC/0ABAAiFf13/QsEACALIBQgFf15/QsEACAIIAj9AAQAIhQgCEEQaiIL/QAEACIV/Xf9CwQAIAsgFCAV/Xn9CwQAIAhBYGohCCAKQX9qIQsgCkF+aiIKIAdKDQALCyAHQQFqIQggByAFRw0ACwJAAkAgAiAZayIIQQ9KDQAgBCAG/QAEAP0LBAAgCEEATA0BQQAhCAJAIAxBEEkNACAMQXBxIQggBCEKIBghCwNAIAsgCv0ABAD9CwAAIAtBEGohCyAKQRBqIQogGkFwaiIaDQALIAwgCEYNAgsDQCAYIAhqIAQgCGotAAA6AAAgDCAIQQFqIghHDQAMAgsLIAMgGWogBv0ABAD9CwAACyAYQRBqIRggAEEQaiEAIAxBcGohDCAZQRBqIhkgAkgNAAsLIARBkARqJICAgIAAC/0MBwV/AXsKfwJ8AX8EfAJ7IABBAWohDEEAIQ0CQCAAQQBIDQACQCAAQQNJDQAgCiALa0EQSQ0AIAxBfnEiDSEOIAohDyALIRADQCAQ/QwAAAAAAAAAAAAAAAAAAAAAIhH9CwMAIA8gEf0LAwAgD0EQaiEPIBBBEGohECAOQX5qIg4NAAsgDCANRg0BCwJAIAAgDWsiEkEBakEDcSIORQ0AIA0gDmohEyALIA1BA3QiEGohDyAKIBBqIRADQCAPQgA3AwAgEEIANwMAIA9BCGohDyAQQQhqIRAgDkF/aiIODQALIBMhDQsgEkEDSQ0AIA1BA3QhEiAAIA1rQQFqIRMgCyEOIAohDQNAIA4gEmoiD0IANwMAIA0gEmoiEEIANwMAIA9BCGpCADcDACAQQQhqQgA3AwAgD0EQakIANwMAIBBBEGpCADcDACAPQRhqQgA3AwAgEEEYakIANwMAIA5BIGohDiANQSBqIQ0gE0F8aiITDQALCwJAIAFBAUgNAAJAIABBAUgNACAAQQF1IhRBf2ohEyABQQF1QX9qIRUgAEEDdCIPQRBqIRYgD0EIaiEXIAohGCALIRlBACEPA0AgCyAPQQFqIhogDGxBA3QiEGpCADcDACAKIBBqQgA3AwAgD0EBdiIPIBUgDyAVSBsgFGwhGyAYIQ0gGSESRAAAAAAAAAAAIRxEAAAAAAAAAAAhHUEAIQ8DQCAPQQF2IhAgEyAQIBNIGyAbakEBdCEQIAkgBSAPai0AACIeQQJ0aioCALshHwJAAkAgAiAPai0AACIOIAggHmotAAAiHksNACAIIAQgD2otAABqLQAAIh4gDmtBACAOIB5JGyEeDAELIA4gHmshHgsgHrdEAAAAAAAA+D+iISACQAJAIAcgEGotAABBgH9qtyAfokQAAAAAAABgQKAiISADIBBqLQAAuCIiYw0AIAYgEGotAABBgH9qtyAfokQAAAAAAABgQKAiISAioUQAAAAAAAAAACAhICJkGyEiDAELICIgIaEhIgsgIkQAAAAAAAD4P6IgIKAhIAJAAkAgByAQQQFyIhBqLQAAQYB/arcgH6JEAAAAAAAAYECgIiEgAyAQai0AALgiImMNACAGIBBqLQAAQYB/arcgH6JEAAAAAAAAYECgIh8gIqFEAAAAAAAAAAAgHyAiZBshHwwBCyAiICGhIR8LIA0gFmogHEQAAAAAAADwPyAfRAAAAAAAAPg/oiAgoCIfRAAAAAAAAEJAoyAfRAAAAAAAAEJAZBugIhwgDUEIaiIQKwMAoDkDACASIBZqIB0gDrigIh0gEkEIaiIOKwMAoDkDACAQIQ0gDiESIAAgD0EBaiIPRw0ACyACIABqIQIgBSAAaiEFIAQgAGohBCAYIBdqIRggGSAXaiEZIBohDyAaIAFHDQAMAgsLQQAhDQJAIAFBKkkNAAJAIAsgAEEDdEEIaiIPIA8gAUF/amxqIhJqIhAgCyAPaiIOIBAgDkkbIAogEmoiEiAKIA9qIg8gEiAPSxtBCGpPDQAgEiAPIBIgD0kbIBAgDiAQIA5LG0EIakkNAQsgDP0RISP9DAAAAAABAAAAAAAAAAAAAAAhESABQf7///8HcSINIQ8DQCALIBH9DAEAAAABAAAAAQAAAAEAAAD9rgEgI/21ASIk/RsAQQN0IhBqQgA3AwAgCiAQakIANwMAIAsgJP0bAUEDdCIQakIANwMAIAogEGpCADcDACAR/QwCAAAAAgAAAAIAAAACAAAA/a4BIREgD0F+aiIPDQALIA0gAUYNAQsgDSEeAkAgASANa0EDcSIQRQ0AIA0gEGohHiAAQQN0QQhqIQ4gDUEBaiAMbEEDdCEPA0AgCyAPakIANwMAIAogD2pCADcDACAPIA5qIQ8gEEF/aiIQDQALCyANIAFrQXxLDQAgASAeayEQIABBBXRBIGohDiALIB5BAWogDGxBA3QiD2ohDSAKIA9qIRIgCyAeQQJqIAxsQQN0Ig9qIQcgCiAPaiEDIAsgHkEDaiAMbEEDdCIPaiETIAogD2ohFiALIB5BBGogDGxBA3QiD2ohHiAKIA9qIQhBACEPA0AgDSAPakIANwMAIBIgD2pCADcDACAHIA9qQgA3AwAgAyAPakIANwMAIBMgD2pCADcDACAWIA9qQgA3AwAgHiAPakIANwMAIAggD2pCADcDACAPIA5qIQ8gEEF8aiIQDQALCwvmHAwBfwR8AX8KfAJ/AnwCfwF8An8BfBB/CnxBACEHAkAgBCsDKCIIIAQrAzgiCSAIIAljGyAEKwNARLgehetRuJ6/oqAiCiAEKwNIIgtjRQ0AIABBAWohDCABQX9qtyENIABBf2q3IQkgAEF9archDiABtyEPIAC3IRBBACEHA0AgBCsDECIIIAQrAzAgCKEgCiAEKwMYIgihoiAEKwM4IAiho6AiESAEKwMAIgggBCsDICAIoSAKIAQrAwgiCKGiIAQrAyggCKGjoCIIoUQtQxzr4ja6P6IhEgJARAAAAAAAAABAIAggCEQAAAAAAAAAQGMbIgggDiARIBEgDmQbIhNlRQ0AIA8gCiASoSIRIBJEw/UoXI/C5T+iIhSgRAAAAAAAAOA/oJwiCyALIA9kGyEVAkACQEQAAAAAAAAAACANIBEgFKFEAAAAAAAA4D+gnCIWIBYgDWQbIBZEAAAAAAAAAABjGyIWmUQAAAAAAADgQWNFDQAgFqohAAwBC0GAgICAeCEACwJAAkAgAEEBarciFiAVIAsgFmMbIguZRAAAAAAAAOBBY0UNACALqiEXDAELQYCAgIB4IRcLIA8gESASRBSuR+F6FPK/oqBEAAAAAAAA4D+gnCILIAsgD2QbIRUCQAJARAAAAAAAAAAAIA0gESASRM3MzMzMzPi/oqBEAAAAAAAA4D+gnCIWIBYgDWQbIBZEAAAAAAAAAABjGyIWmUQAAAAAAADgQWNFDQAgFqohAQwBC0GAgICAeCEBCwJAAkAgAUEBarciFiAVIAsgFmMbIguZRAAAAAAAAOBBY0UNACALqiEYDAELQYCAgIB4IRgLIA8gEkSamZmZmZnZP6IiFSARoEQAAAAAAADgP6CcIgsgCyAPZBshGQJAAkBEAAAAAAAAAAAgDSARIBJEAAAAAAAA4D+iIhqhRAAAAAAAAOA/oJwiFiAWIA1kGyAWRAAAAAAAAAAAYxsiFplEAAAAAAAA4EFjRQ0AIBaqIRsMAQtBgICAgHghGwsCQAJAIBtBAWq3IhYgGSALIBZjGyILmUQAAAAAAADgQWNFDQAgC6ohHAwBC0GAgICAeCEcCyAPIBJEw/UoXI/C7T+iIh0gEaBEAAAAAAAA4D+gnCILIAsgD2QbIRkCQAJARAAAAAAAAAAAIA0gESAdoUQAAAAAAADgP6CcIhYgFiANZBsgFkQAAAAAAAAAAGMbIhaZRAAAAAAAAOBBY0UNACAWqiEeDAELQYCAgIB4IR4LAkACQCAeQQFqtyIWIBkgCyAWYxsiC5lEAAAAAAAA4EFjRQ0AIAuqIR8MAQtBgICAgHghHwsgDyASRB+F61G4HtU/oiIgIBGgRAAAAAAAAOA/oJwiCyALIA9kGyEWAkACQEQAAAAAAAAAACANIBEgIKFEAAAAAAAA4D+gnCIRIBEgDWQbIBFEAAAAAAAAAABjGyIRmUQAAAAAAADgQWNFDQAgEaohIQwBC0GAgICAeCEhCwJAAkAgIUEBarciESAWIAsgEWMbIhGZRAAAAAAAAOBBY0UNACARqiEiDAELQYCAgIB4ISILIBJEAAAAAAAAHECjIREgDCAXbCEjIAwgGGwhJCAMIBxsISUgDCAfbCEmIAwgImwhJyAPIBUgCqBEAAAAAAAA4D+gnCILIAsgD2QbIRUCQAJARAAAAAAAAAAAIA0gEkSamZmZmZmpP6IgCqBEAAAAAAAA4D+gnCIWIBYgDWQbIBZEAAAAAAAAAABjGyIWmUQAAAAAAADgQWNFDQAgFqohKAwBC0GAgICAeCEoCyARRAAAAAAAAPA/YyEpICNBA3QhIyAkQQN0ISQgJUEDdCEqICZBA3QhKyAnQQN0IScgGCABayEsIBwgG2shLSAfIB5rIS4gIiAhayEvIBcgAGshMAJAAkAgKEEBarciFiAVIAsgFmMbIguZRAAAAAAAAOBBY0UNACALqiEiDAELQYCAgIB4ISILRAAAAAAAAPA/IBEgKRshMSADICNqISUgAiAkaiEmIAIgKmohFyACICtqIRggAiAnaiEcIAIgI2ohHyAstyEyIC23ITMgLrchNCAvtyE1IDC3ITYgAyAMICJsQQN0aiEnICIgKGu3ITcgAyAMIABsQQN0IgBqISkgAiAMIAFsQQN0aiEqIAIgDCAbbEEDdGohIiACIAwgHmxBA3RqISMgAiAMICFsQQN0aiEhIAIgAGohJCADIAwgKGxBA3RqISsgEpohEQNAIBAgHSAIoEQAAAAAAADgP6CcIgsgCyAQZBshFQJAAkBEAAAAAAAAAAAgCSARRMP1KFyPwu0/oiAIoEQAAAAAAADgP6CcIhYgFiAJZBsgFkQAAAAAAAAAAGMbIhaZRAAAAAAAAOBBY0UNACAWqiEADAELQYCAgIB4IQALAkACQCAAQQFqtyIWIBUgCyAWYxsiC5lEAAAAAAAA4EFjRQ0AIAuqIQEMAQtBgICAgHghAQsgHCABQQN0IhtqKwMAICEgG2orAwChIBwgAEEDdCIbaisDAKEhFSAhIBtqKwMAIRkgASAAa7chOCAQIBQgCKBEAAAAAAAA4D+gnCILIAsgEGQbITkCQAJARAAAAAAAAAAAIAkgCCAUoUQAAAAAAADgP6CcIhYgFiAJZBsgFkQAAAAAAAAAAGMbIhaZRAAAAAAAAOBBY0UNACAWqiEADAELQYCAgIB4IQALIBUgGaAhFiA1IDiiIRUCQAJAIABBAWq3IhkgOSALIBljGyILmUQAAAAAAADgQWNFDQAgC6ohAQwBC0GAgICAeCEBCyAWIBWjIRUgHyABQQN0IhtqKwMAICQgG2orAwChIB8gAEEDdCIeaisDAKEgJCAeaisDAKAgNiABIABrt6IiOaMiCyALoCEZIBAgICAIoEQAAAAAAADgP6CcIgsgCyAQZBshOAJAAkBEAAAAAAAAAAAgCSARRB+F61G4HtU/oiAIoEQAAAAAAADgP6CcIhYgFiAJZBsgFkQAAAAAAAAAAGMbIhaZRAAAAAAAAOBBY0UNACAWqiEADAELQYCAgIB4IQALIBkgFaAhFgJAAkAgAEEBarciFSA4IAsgFWMbIguZRAAAAAAAAOBBY0UNACALqiEBDAELQYCAgIB4IQELAkAgFiAYIAFBA3QiKGorAwAgIyAoaisDAKEgGCAAQQN0IihqKwMAoSAjIChqKwMAoCA0IAEgAGu3oqOgRAAAAAAAANA/oiILRClcj8L1KMw/Yw0AIBAgEkTNzMzMzMz4P6IgCKBEAAAAAAAA4D+gnCIWIBYgEGQbIRkCQAJARAAAAAAAAAAAIAkgEkQUrkfhehTyP6IgCKBEAAAAAAAA4D+gnCIVIBUgCWQbIBVEAAAAAAAAAABjGyIVmUQAAAAAAADgQWNFDQAgFaohAAwBC0GAgICAeCEACwJAAkAgAEEBarciFSAZIBYgFWMbIhaZRAAAAAAAAOBBY0UNACAWqiEBDAELQYCAgIB4IQELIBcgAUEDdCIoaisDACAiIChqKwMAoSAXIABBA3QiKGorAwChICIgKGorAwCgIRkgMyABIABrt6IhOCAQIBFEFK5H4XoU8j+iIAigRAAAAAAAAOA/oJwiFiAWIBBkGyE6AkACQEQAAAAAAAAAACAJIBFEzczMzMzM+D+iIAigRAAAAAAAAOA/oJwiFSAVIAlkGyAVRAAAAAAAAAAAYxsiFZlEAAAAAAAA4EFjRQ0AIBWqIQAMAQtBgICAgHghAAsgGSA4oyEVAkACQCAAQQFqtyIZIDogFiAZYxsiFplEAAAAAAAA4EFjRQ0AIBaqIQEMAQtBgICAgHghAQsgFyABQQN0IihqKwMAICIgKGorAwChIBcgAEEDdCIoaisDAKEgIiAoaisDAKAgMyABIABrt6KjIjggFWQhASAQIBJEzczMzMzM3D+iIAigRAAAAAAAAOA/oJwiFiAWIBBkGyE6AkACQEQAAAAAAAAAACAJIBFEzczMzMzM3D+iIAigRAAAAAAAAOA/oJwiGSAZIAlkGyAZRAAAAAAAAAAAYxsiGZlEAAAAAAAA4EFjRQ0AIBmqIQAMAQtBgICAgHghAAsgOCAVIAEbIRUCQAJAIABBAWq3IhkgOiAWIBljGyIWmUQAAAAAAADgQWNFDQAgFqohAQwBC0GAgICAeCEBCyAVICYgAUEDdCIoaisDACAqIChqKwMAoSAmIABBA3QiKGorAwChICogKGorAwCgIDIgASAAa7eioyIWIBUgFmQbIRkgECAaIAigRAAAAAAAAOA/oJwiFiAWIBBkGyE4AkACQEQAAAAAAAAAACAJIBFEAAAAAAAA4D+iIAigRAAAAAAAAOA/oJwiFSAVIAlkGyAVRAAAAAAAAAAAYxsiFZlEAAAAAAAA4EFjRQ0AIBWqIQAMAQtBgICAgHghAAsgCyAZoSEVAkACQCAAQQFqtyILIDggFiALYxsiC5lEAAAAAAAA4EFjRQ0AIAuqIQEMAQtBgICAgHghAQtEAAAAAAAA0L9EMzMzMzMz4z8gJyABQQN0IihqKwMAICsgKGorAwChICcgAEEDdCIoaisDAKEgKyAoaisDAKAgNyABIABrt6KjICUgG2orAwAgKSAbaisDAKEgJSAeaisDAKEgKSAeaisDAKAgOaOhRAAAAAAA4G9AoyILIAtEMzMzMzMz4z9kGyALRAAAAAAAANC/YxtEmpmZmZmZ6T+iIBWgIgtEmpmZmZmZyT9kRQ0AIAcgBk4NBCAFIAdBBXRqIgAgCDkDACAAQQhqIAo5AwAgAEEQaiASOQMAIABBGGogCzkDACAHQQFqIQcLIDEgCKAiCCATZQ0ACyAEKwNIIQsLIApEAAAAAAAA8D8gEkQAAAAAAAAiQKMiCCAIRAAAAAAAAPA/YxugIgogC2MNAAsLIAcLxgkGAX8DfQN/An0PfwN9IAhBtAFvIQ0CQCALQQFIDQAgCkEBSA0AIAYgByANG7IgC7KVIQ4gByAGIA0bsiAKspUhD0MAAIA/Qxe3kT8gCRshECAIQdoARiERIAhBtAFHIRJBACETA0ACQAJAIA4gE7JDAACAPpIiFJQiFYtDAAAAT11FDQAgFaghFgwBC0GAgICAeCEWCyAWQX9zIg0gBmohFyANIAdqIRgCQAJAIA4gFEMAAAA/kpQiFItDAAAAT11FDQAgFKghGQwBC0GAgICAeCEZCyAZQX9zIg0gBmohGiANIAdqIRtBACEcA0ACQAJAIA8gHLJDAACAPpIiFJQiFYtDAAAAT11FDQAgFaghDQwBC0GAgICAeCENCyANIR0gFiEeAkAgCEUNAAJAIBFFDQAgDUF/cyAHaiEeIBYhHQwBCwJAIAhBtAFGDQAgFyEdIA0hHgwBCyANQX9zIAZqIR0gGCEeCyADIB5BAXUgBGwgHUEBdSAFbGoiH2otAAAhICACIB9qLQAAISECQAJAIA8gFEMAAAA/kpQiFItDAAAAT11FDQAgFKghHwwBC0GAgICAeCEfCyAAIB4gAWxqIB1qLQAAISIgHyEeIBYhHQJAIAhFDQACQAJAIBENACASDQEgH0F/cyAGaiEeIBghHQwCCyAfQX9zIAdqIR0gFiEeDAELIBchHiAfIR0LIAMgHUEBdSAEbCAeQQF1IAVsaiIjai0AACEkICEgAiAjai0AAGohISAiIAAgHSABbGogHmotAABqIR0CQAJAIAgNACANIR4gGSENDAELAkACQCARDQAgEg0BIA1Bf3MgBmohHiAbIQ0MAgsgDUF/cyAHaiENIBkhHgwBCyAaIR4LICAgJGohICADIA1BAXUgBGwgHkEBdSAFbGoiImotAAAhIyAhIAIgImotAABqISEgHSAAIA0gAWxqIB5qLQAAaiEeAkACQCAIDQAgHyENIBkhHwwBCwJAAkAgEQ0AIBINASAfQX9zIAZqIQ0gGyEfDAILIB9Bf3MgB2ohHyAZIQ0MAQsgGiENCyAgICNqIR0gAyAfQQF1IARsIA1BAXUgBWxqIiBqLQAAISIgAiAgai0AACEgIAAgHyABbGogDWotAAAhDSAMQf8BOgADAkACQEMAAH9DICEgIGqyQwAAgD6UQwAAAMOSIBCUIiVDTYTtP5QgHiANarJDAACAPpQiFCAUQwAAgMGSQw8LlT+UIAkbIhSSIhUgFUMAAH9DYBsiJkMAAIBPXSAmQwAAAABgcUUNACAmqSENDAELQQAhDQsgDEEAIA0gFUMAAAAAXRs6AAICQAJAQwAAf0MgHSAiarJDAACAPpRDAAAAw5IgEJQiJ0MMk8k/lCAUkiIVIBVDAAB/Q2AbIiZDAACAT10gJkMAAAAAYHFFDQAgJqkhDQwBC0EAIQ0LIAxBACANIBVDAAAAAF0bOgAAAkACQEMAAH9DICdDzqrvvpQgJUOSyz++lCAUkpIiFCAUQwAAf0NgGyIVQwAAgE9dIBVDAAAAAGBxRQ0AIBWpIQ0MAQtBACENCyAMQQAgDSAUQwAAAABdGzoAASAMQQRqIQwgCiAcQQFqIhxHDQALIBNBAWoiEyALRw0ACwsLAEoEbmFtZQAKCWNhbGMud2FzbQEjBgAEYmFzZQEEY29udgIDbWVkAwRkaWZmBARzY2FuBQN5dXYHEgEAD19fc3RhY2tfcG9pbnRlcgA4CXByb2R1Y2VycwEMcHJvY2Vzc2VkLWJ5AQxVYnVudHUgY2xhbmcRMTguMS4zICgxdWJ1bnR1MSkAQg90YXJnZXRfZmVhdHVyZXMEKwtidWxrLW1lbW9yeSsPbXV0YWJsZS1nbG9iYWxzKwhzaWduLWV4dCsHc2ltZDEyOA==';
let FAST=null;try{const t=typeof Buffer!=='undefined'?Buffer.from(CALC,'base64'):Uint8Array.from(atob(CALC),c=>c.charCodeAt(0));FAST=new WebAssembly.Module(t)}catch(e){}
class Fast{ // 1つの大きさの絵に使う置き場所を、まとめて取る
  constructor(w,h){const X=new WebAssembly.Instance(FAST,{}).exports,n=w*h,c=(w>>1)*(h>>1)*2;this.x=X;let o=X.base()+15&~15;const al=(b,T,k)=>{o=o+15&~15;const a=o;o+=b;return[a,T,k]},t=(w+1)*(h+1),Q={rgba:al(n*4,Uint8Array,n*4),Y:al(n+16,Uint8Array,n),C:al(c+16,Uint8Array,c),yl:al(n,Uint8Array,n),yh:al(n,Uint8Array,n),cl:al(c,Uint8Array,c),ch:al(c,Uint8Array,c),T:al(256,Uint8Array,256),G:al(1024,Float32Array,256),I:al(t*8,Float64Array,t),L:al(t*8,Float64Array,t),P:al(80,Float64Array,10),O:al(4096*32,Float64Array,4096*4),out:al(n+32,Uint8Array,n+32)},S=o+15&~15;
    this.max=32*(n+16);const need=S+this.max+64,M=X.memory;if(need>M.buffer.byteLength)M.grow(Math.ceil((need-M.buffer.byteLength)/65536));this.p={};this.S=S;for(const k in Q){const[a,T,m]=Q[k];this.p[k]=a;this[k]=new T(M.buffer,a,m)}this.st=new Uint8Array(M.buffer,S,this.max)}
}

/* ---------- 投球の分析 ----------
   1コマずつ受け取り、その場で計算する。frame() と flush() は、起きたことの一覧を返す。
   ready＝背景の準備ができた / ball＝転がっている位置 / shot＝1投の結果 / miss＝見えたが測れなかった */
class Analyzer{
  constructor(c){ // c:{w,h,guide:{fl,fr,bl,br},lag} 切り出した画像の大きさと、その中のガイド位置。lag＝先のコマまで見てから計算する秒数（動画用）
    Object.assign(this,c);this.lag=c.lag||0;this.cw=c.w>>1;this.ch=c.h>>1;
    const g=c.guide;const LN=[[39,0],[0,0],[39,FAR_FT],[0,FAR_FT]],PX=[g.fl,g.fr,g.bl,g.br];this.map=homography(PX,LN);this.inv=homography(LN,PX);
    const ln=(a,b)=>y=>a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1]),lv=(a,b)=>x=>a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0]);
    this.xl=ln(g.fl,g.bl);this.xr=ln(g.fr,g.br);this.farAt=lv(g.bl,g.br);this.nearAt=lv(g.fl,g.fr);
    this.farY=(g.bl[1]+g.br[1])/2;this.nearY=Math.max(g.fl[1],g.fr[1]);this.farW=g.br[0]-g.bl[0];
    this.ref=null;this.gain=1;this.occ=0;this.cal=null;this.still=null;this.moved=-9;this.dirty=false;this.shift=[0,0];this.gw=null;this.pl=null;this.on=-9;this.keep=[];this.queue=[];this.ring=[];this.lastS=-9;this.bgY=null;this.build=null;this.H=[];this.M=[];this.pend=null;this.quiet=-9;this.last=null;this.n=0;this.dt=1;this.tp=null;
    this.fx=null;if(FAST&&!c.slow)try{this.fx=new Fast(c.w,c.h)}catch(e){}
    this.full=null;this.pw=null;this.seed=false;if(c.mem){this.cal=c.mem.cal||null;this.seed=!!this.cal;this.full=c.mem.full||null}
    this.old=null;this.oldIn=this.old0=c.old||null;this.lostT=null;   // mem＝同じ位置で撮った、前の投球で分かったこと
  }
  frame(rgba,t){
    const{w,h,cw,ch}=this,F={t,Y:new Uint8Array(w*h),C:new Uint8Array(cw*ch*2)},{Y,C}=F;
    const X=this.fx;if(X){X.rgba.set(rgba.length===w*h*4?rgba:rgba.subarray(0,w*h*4));X.x.conv(X.p.rgba,w,h,X.p.Y,X.p.C);Y.set(X.Y);C.set(X.C)}else{
    for(let i=0,j=0;i<w*h;i++,j+=4)Y[i]=(rgba[j]*77+rgba[j+1]*150+rgba[j+2]*29)>>8;
    for(let y=0,k=0;y<ch;y++)for(let x=0;x<cw;x++,k+=2){
      const a=(y*2*w+x*2)*4,b=a+w*4,r=rgba[a]+rgba[a+4]+rgba[b]+rgba[b+4],g=rgba[a+1]+rgba[a+5]+rgba[b+1]+rgba[b+5],l=rgba[a+2]+rgba[a+6]+rgba[b+2]+rgba[b+6],yy=(r*77+g*150+l*29)>>8;
      C[k]=clamp(128+(l-yy)*.141,0,255);C[k+1]=clamp(128+(r-yy)*.178,0,255);
    }}
    this.align(F);this.n++;
    // 画面が急に変わった時（カメラが動いた、動画の場面が切り替わった）は、背景を作り直す
    if(this.lost){if(this.lostT==null)this.lostT=t;this.lostN=(this.lostN||0)+1;if(this.lostN>=6&&t-this.lostT>.25){Object.assign(this,{ref:null,shift:[0,0],gain:1,lost:false,lostT:null,lostN:0,ring:[],lastS:-9,bgY:null,build:null,H:[],GH:[],gp:null,gw:null,pw:null,pl:null,pend:null,queue:[],keep:[],M:[],prev:null,rdy:null,still:null,dirty:false,moved:-9,occ:0,old:null,oldIn:this.old0,on:-9,last:null,tp:null});return[{type:'cut',t}]}}else{this.lostT=null;this.lostN=0}
    // ピンのあたりの動き（左半分・右半分）
    const P=this.prev,Z=F.Y,mv=[0,0];if(P){const x0=Math.max(0,Math.round(this.guide.bl[0])),x2=Math.min(w,Math.round(this.guide.br[0])),xm=(x0+x2)>>1;let n=[0,0];
      for(let x=x0;x<x2;x++){const q=x<xm?0:1,f=this.farAt(x),y1=Math.round(f-this.farW*.06),y0=Math.max(0,Math.round(f-this.farW*.36));for(let y=y0;y<y1;y++){mv[q]+=Math.abs(Z[y*w+x]-P[y*w+x]);n[q]++}}mv[0]/=n[0]||1;mv[1]/=n[1]||1}
    this.prev=F.Y;this.M.push([t,mv[0],mv[1]]);while(this.M[0][0]<t-8)this.M.shift();
    // 背景の材料を、まばらに集める
    const hid=this.occ>.14&&t-this.lastS<8;   // 人がレーンの前に立っている間は、背景に入れない
    // 撮影中：ピンのあたりが動いている間（ピンの片づけ、人の横切り）は背景に入れない。落ち着いたら、新しく集め直す
    if(!this.lag&&this.bgY){const m=Math.max(mv[0],mv[1]);if(this.still==null)this.still=median(this.M.slice(1).map(x=>Math.max(x[1],x[2])));if(this.dirty&&t-this.dT>3)this.still=Math.max(this.still,Math.min(3.5,median(this.M.filter(x=>x[0]>t-1).map(x=>Math.max(x[1],x[2])))));   // 映像がざらつく時に、待ち続けないようにする
      if(m<this.still*1.6+1.2)this.still+=.03*(m-this.still);else{if(!this.dirty)this.dT=t;this.moved=t;this.dirty=true}
      if(this.dirty&&t-this.moved>1.1){this.dirty=false;this.ring=[];this.build=null}}
    if(!hid&&!this.dirty&&t-this.lastS>=(this.ring.length<14?.09:this.lag?.16:.3)){this.lastS=t;this.ring.push(F);if(this.ring.length>25)this.ring.shift()}
    this.queue.push(F);const ev=[];
    if(!this.bgY){if(this.ring.length>=14){this.background();ev.push({type:'ready'})}else return ev}
    else if(this.lag)this.rolling();
    else if(this.ring.length>=12&&!this.dirty)this.rolling();
    while(this.queue.length&&this.queue[0].t<=t-this.lag)this.step(this.queue.shift(),ev);
    return ev;
  }
  flush(){const ev=[];if(!this.bgY){if(this.ring.length<6)return[{type:'short'}];this.background()}
    while(this.queue.length)this.step(this.queue.shift(),ev);if(this.pend)this.finish(ev,true);this.tail(ev,true);if(this.gw)this.gutEnd(ev);if(this.pw)this.count(null,ev,true);return ev}
  /* 手ぶれ：ピンより上の壁の模様で、最初のコマからのずれを測る */
  align(F){
    const{w,h}=this,S=20,Y=F.Y;
    if(!this.ref){const R=this.ref=Y.slice(),yb=Math.floor(this.farY-this.farW*.5),bl=[];
      for(let y=8;y+S<yb-6;y+=S>>1)for(let x=8;x+S<w-8;x+=S){let gx=0,gy=0;
        for(let j=0;j<S;j+=2)for(let i=0;i<S;i+=2){const p=(y+j)*w+x+i;gx+=Math.abs(R[p+1]-R[p-1]);gy+=Math.abs(R[p+w]-R[p-w])}bl.push([Math.min(gx,gy),x,y])}
      bl.sort((a,b)=>b[0]-a[0]);this.blocks=bl.filter(b=>b[0]>500).slice(0,18);return}
    this.lost=false;if(this.blocks.length<4)return;const g0=this.gain,LT=new Uint8Array(256);for(let i=0;i<256;i++)LT[i]=Math.min(255,i*g0+.5);const R=this.ref,[px,py]=this.shift,X=[],Z=[],cx=Math.round(px),cy=Math.round(py);
    for(const[,x,y]of this.blocks){let best=1e9,bx=0,by=0;const E=new Map();
      const sad=(dx,dy)=>{const k=dx*999+dy;if(E.has(k))return E.get(k);let s=0;if(x+dx<1||y+dy<1||x+dx+S>=w||y+dy+S>=h)s=1e9;else for(let j=0;j<S;j+=2){const a=(y+j)*w+x,b=(y+dy+j)*w+x+dx;for(let i=0;i<S;i+=2)s+=Math.abs(R[a+i]-LT[Y[b+i]])}E.set(k,s);return s};
      for(let dy=cy-4;dy<=cy+4;dy++)for(let dx=cx-4;dx<=cx+4;dx++){const s=sad(dx,dy);if(s<best){best=s;bx=dx;by=dy}}
      const sub=(a,b,c)=>{const d=a+c-2*b;return d>0?clamp((a-c)/(2*d),-.5,.5):0};
      if(best<2200){X.push(bx+sub(sad(bx-1,by),best,sad(bx+1,by)));Z.push(by+sub(sad(bx,by-1),best,sad(bx,by+1)))}}
    this.lost=X.length<Math.max(2,this.blocks.length*.25);
    if(X.length>=4){const mx=median(X),my=median(Z);if(X.filter((v,i)=>Math.hypot(v-mx,Z[i]-my)<1).length>=X.length*.4)this.shift=[mx,my]}
    // 明るさ：カメラの自動調整を、壁の明るさをもとに打ち消す
    const sx0=Math.round(this.shift[0]),sy0=Math.round(this.shift[1]),Q=[];for(const[,x,y]of this.blocks){if(x+sx0<0||y+sy0<0||x+sx0+S>w||y+sy0+S>h)continue;let a=0,b=0,d=0;for(let j=0;j<S;j+=2)for(let i=0;i<S;i+=2){const u=R[(y+j)*w+x+i],v=Y[(y+sy0+j)*w+x+sx0+i];if(v>245||u>245)continue;a+=u;b+=v;d+=Math.abs(u-v*g0)}if(b>400&&d<a*.35)Q.push(a/b)}
    if(Q.length>=4)this.gain=.4*g0+.6*clamp(median(Q),.5,2);
    if(Math.abs(this.gain-1)>.012){const G=this.gain,L=new Uint8Array(256),D=new Uint8Array(256);for(let i=0;i<256;i++){L[i]=Math.min(255,i*G+.5);D[i]=clamp(128+(i-128)*G+.5,0,255)}for(let i=0;i<Y.length;i++)Y[i]=L[Y[i]];const C=F.C;for(let i=0;i<C.length;i++)C[i]=D[C[i]]}
    const[sx,sy]=this.shift;F.s=[sx,sy];if(Math.abs(sx)>.12||Math.abs(sy)>.12){F.Y=warp(F.Y,w,h,1,sx,sy);F.C=warp(F.C,this.cw,this.ch,2,sx/2,sy/2)}
  }
  /* ボールのいない背景（コマの中央値）。まわり1画素の幅を持たせ、ちらつきを無視する */
  slice(B,y0,y1){ // y0〜y1行ぶんの中央値（Cは半分の細かさ）
    const{w,cw,ch}=this,S=B.S,n=S.length,v=new Uint8Array(n);
    const X=this.fx,med=(key,o,a,b)=>{b=Math.min(b,o.length);const m=b-a;if(X&&m>0&&n<=32&&n*m<=X.max){for(let k=0;k<n;k++)X.st.set(S[k][key].subarray(a,b),k*m);X.x.med(X.S,n,m,X.p.out);o.set(X.out.subarray(0,m),a);return}for(let p=a;p<b;p++){for(let k=0;k<n;k++){const z=S[k][key][p];let j=k;while(j&&v[j-1]>z){v[j]=v[j-1];j--}v[j]=z}o[p]=v[n>>1]}};
    med('Y',B.Y,y0*w,y1*w);med('C',B.C,Math.min(ch,y0>>1)*cw*2,Math.min(ch,y1>>1)*cw*2);
  }
  env(A,W,H,c){const lo=new Uint8Array(A.length),hi=new Uint8Array(A.length),a=new Uint8Array(A.length),b=new Uint8Array(A.length),R=W*c;
    for(let y=0;y<H;y++)for(let x=0;x<R;x++){const p=y*R+x,u=A[x>=c?p-c:p],v=A[p],z=A[x<R-c?p+c:p];a[p]=u<v?(u<z?u:z):(v<z?v:z);b[p]=u>v?(u>z?u:z):(v>z?v:z)}
    for(let y=0;y<H;y++)for(let x=0;x<R;x++){const p=y*R+x,q=y?p-R:p,s=y<H-1?p+R:p;lo[p]=Math.min(a[q],a[p],a[s]);hi[p]=Math.max(b[q],b[p],b[s])}return{lo,hi}}
  start(){return{S:this.ring.slice(),Y:new Uint8Array(this.w*this.h),C:new Uint8Array(this.cw*this.ch*2),y:0}}
  done(B){if(this.rdy==null)this.rdy=this.tp??B.S.at(-1).t;const Q=this.recall(B);this.bgY=this.env(B.Y,this.w,this.h,1);this.bgC=this.env(B.C,this.cw,this.ch,2);if(Q)this.widen(B);const X=this.fx;if(X){X.yl.set(this.bgY.lo);X.yh.set(this.bgY.hi);X.cl.set(this.bgC.lo);X.ch.set(this.bgC.hi)}if(!this.pend)this.pinRuler()}
  /* 前の背景を覚えておく。投げる人が長く構えていると、体まで背景に入り、動いたあとに「何もない所」が球に見えてしまう。
     少し前までそこに見えていた床と同じなら、球ではないとみなす。レーンの上だけ（ピンのあたりは使わない） */
  recall(B){
    const{w,h,cw,ch}=this,n=w*h,y0=clamp(Math.round(this.farY+this.farW*.06),0,h)&~1;this.y9=y0;
    if(this.oldIn){const o=this.oldIn,O={Y:new Uint8Array(n),C:new Uint8Array(cw*ch*2),n:new Uint8Array(n),m:new Uint8Array(cw*ch)},H=homography([this.guide.fl,this.guide.fr,this.guide.bl,this.guide.br],[o.guide.fl,o.guide.fr,o.guide.bl,o.guide.br]);this.oldIn=null;
      if(H){let ok=0,c=0;const ow=o.w>>1,oh=o.h>>1;for(let y=y0;y<h;y++)for(let x=0;x<w;x++){const[X,Y]=H(x,y),a=Math.round(X),b=Math.round(Y),q=y*w+x;if(a<0||b<0||a>=o.w||b>=o.h){O.Y[q]=B.Y[q];if(!(x&1)&&!(y&1)&&(x>>1)<cw&&(y>>1)<ch){const k=((y>>1)*cw+(x>>1))*2;O.C[k]=B.C[k];O.C[k+1]=B.C[k+1]}continue}
          O.Y[q]=o.Y[b*o.w+a];if(!(x&1)&&!(y&1)&&(x>>1)<cw&&(y>>1)<ch){const k=((y>>1)*cw+(x>>1))*2,z=(Math.min(oh-1,b>>1)*ow+Math.min(ow-1,a>>1))*2;O.C[k]=o.C[z];O.C[k+1]=o.C[z+1]}if(!(x&3)&&!(y&3)&&x>this.xl(y)&&x<this.xr(y)){c++;if(Math.abs(O.Y[q]-B.Y[q])<16)ok++}}
        if(c>50&&ok>c*.45)this.old=O}}
    const O=this.old;if(!O){this.old={Y:B.Y.slice(),C:B.C.slice(),n:new Uint8Array(n),m:new Uint8Array(cw*ch)};return false}
    let any=0;for(let p=y0*w;p<n;p++){if(Math.abs(O.Y[p]-B.Y[p])<=13){O.Y[p]=B.Y[p];O.n[p]=0}else if(++O.n[p]>=10){O.Y[p]=B.Y[p];O.n[p]=0}else any++}
    for(let p=(y0>>1)*cw;p<cw*ch;p++){const k=p*2;if(Math.abs(O.C[k]-B.C[k])<=5&&Math.abs(O.C[k+1]-B.C[k+1])<=5){O.C[k]=B.C[k];O.C[k+1]=B.C[k+1];O.m[p]=0}else if(++O.m[p]>=10){O.C[k]=B.C[k];O.C[k+1]=B.C[k+1];O.m[p]=0}else any++}
    return any>30}
  widen(B){
    const{w,h,cw,ch}=this,O=this.old,y0=this.y9,G=(lo,hi,A,N,W,H,c,s0)=>{const R=W*c;for(let y=s0;y<H;y++)for(let x=0;x<W;x++){if(!N[y*W+x])continue;for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){const X=x+i,Y=y+j;if(X<0||Y<s0||X>=W||Y>=H)continue;for(let k=0;k<c;k++){const p=Y*R+X*c+k,v=A[y*R+x*c+k];if(v<lo[p])lo[p]=v;if(v>hi[p])hi[p]=v}}}};
    G(this.bgY.lo,this.bgY.hi,O.Y,O.n,w,h,1,y0);G(this.bgC.lo,this.bgC.hi,O.C,O.m,cw,ch,2,y0>>1)}
  /* 次の録画へ渡す背景 */
  leave(){return this.old&&{Y:this.old.Y,C:this.old.C,w:this.w,h:this.h,guide:this.guide}}
  background(){const B=this.start();this.slice(B,0,this.h+1&~1);this.done(B)}
  rolling(){ // 撮影中は、少しずつ背景を作り直す
    if(!this.build){this.build=this.start();return}
    const B=this.build,y1=Math.min(this.h,B.y+(Math.ceil(this.h/24)+1&~1));this.slice(B,B.y,y1);B.y=y1;if(y1>=this.h){this.done(B);this.build=null}
  }
  /* スマホは暗い所だけを自動で明るくすることがある。背景の明るさごとに、今のコマでの明るさを求める */
  tone(F){
    const{w,h}=this,B=Array.from({length:16},()=>[]);if(!this.pts){this.pts=[];let q=7;const rnd=()=>(q=(q*16807)%2147483647)/2147483647;
      for(let i=0;i<9000&&this.pts.length<2600;i++){const y=Math.floor(this.farY+(this.nearY-this.farY)*(.1+.9*rnd())),x=Math.floor(this.xl(y)+(this.xr(y)-this.xl(y))*rnd());if(x>1&&y>1&&x<w-2&&y<h-2)this.pts.push(y*w+x)}}
    for(const p of this.pts){const l=this.bgY.lo[p],u=this.bgY.hi[p];if(u-l<16)B[(l+u)>>5].push(F.Y[p]-(l+u)/2)}
    const T=this.tn||(this.tn=new Float32Array(16)),W=new Float32Array(16);
    for(let i=0;i<16;i++)if(B[i].length>50){T[i]=.45*T[i]+.55*clamp(median(B[i]),-45,45);W[i]=1}
    let oc=0;const idx=[];for(let i=0;i<16;i++)if(W[i])idx.push(i);const L=new Uint8Array(256),G=new Float32Array(256);
    for(let v=0;v<256;v++){let d=0;if(idx.length){const z=v/16-.5;let a=idx[0],b=idx.at(-1);for(const i of idx){if(i<=z)a=i;if(i>=z){b=i;break}}if(z<=idx[0])d=T[idx[0]]*Math.min(1,v/(idx[0]*16+8));else if(z>=idx.at(-1))d=T[idx.at(-1)];else d=T[a]+(b>a?(T[b]-T[a])*(z-a)/(b-a):0)}L[v]=clamp(v+d+.5,0,255);G[v]=clamp((v+d+6)/(v+6),.5,2)}
    F.L=L;F.G=G;for(const p of this.pts)if(F.Y[p]>L[this.bgY.hi[p]]+22||F.Y[p]<L[this.bgY.lo[p]]-22)oc++;this.occ=oc/(this.pts.length||1);
  }
  /* 奥はとても小さく映るので、線だけだと1〜2枚ずれる。立っているピンの位置（決まっている）を物差しにして直す */
  pinRuler(){
    const{w,h}=this,Q=[];
    for(let k=-3;k<=3;k++){const a=Math.abs(k),ft=60+a*.866,b=19.5-k*5.64,[px,py]=this.inv(b,ft),W=this.xr(py)-this.xl(py),sp=W*.134;
      // ピンの胴の高さの明るさから、中心を求める
      const pr=[],x0=px-sp*.95,n=Math.max(16,Math.round(sp*1.9*2));for(let i=0;i<=n;i++){const x=x0+sp*1.9*i/n;let v=0,c=0;for(const e of[.085,.105,.125,.145,.165]){const y=Math.round(py-W*e),X=Math.floor(x),f=x-X;if(y<0||y>=h||X<0||X>=w-1)continue;const p=y*w+X,A=(this.bgY.lo[p]+this.bgY.hi[p])/2,B=(this.bgY.lo[p+1]+this.bgY.hi[p+1])/2;v+=A*(1-f)+B*f;c++}pr.push(c?v/c:0)}
      // ピンの太さ（レーン幅の約11%）の窓で、両わきの暗がりとの差が一番大きい所
      let best=null;const hw=W*.053,F=(c)=>{let a=0,na=0,o=0,no=0;for(let i=0;i<=n;i++){const d=Math.abs(x0+sp*1.9*i/n-c);if(d<hw){a+=pr[i];na++}else if(d<hw*1.45){o+=pr[i];no++}}return na&&no?a/na-o/no:-1};
      const L=[];for(let c=px-sp*.5;c<=px+sp*.5;c+=.25)L.push([F(c),c]);for(const q of L)if(!best||q[0]>best[0])best=q;
      if(best[0]>14){let z=0,zw=0;for(const q of L)if(q[0]>best[0]*.9&&Math.abs(q[1]-best[1])<sp*.2){z+=q[1]*(q[0]-best[0]*.88);zw+=q[0]-best[0]*.88}const X=z/zw;Q.push({k,x:X,m:this.map(X,py)[0],b,v:best[0]})}}
    if(Q.length<5)return;
    // 枚数のずれを、一次式で合わせる。1本だけ外れたものは捨てる
    let U=Q,f=null;for(let i=0;i<3;i++){f=polyfit(U.map(q=>q.m-19.5),U.map(q=>q.b),U.map(()=>1),1);if(!f)return;const e=U.map(q=>Math.abs(poly(f,q.m-19.5)-q.b)),m=Math.max(...e);this.pinErr=m;if(m<.55)break;if(U.length<=5)return;U=U.filter((_,j)=>e[j]<m)}
    if(this.pinErr>.9||Math.abs(f[0]-19.5)>4.5||Math.abs(f[1]-1)>.16)return;
    const c=this.seed?null:this.cal;this.seed=false;this.cal=c?[c[0]*.5+f[0]*.5,c[1]*.5+f[1]*.5]:f;
  }
  /* ---------- 残ったピン ----------
     当たったあと、片づけの板が下りてきても、立っているピンの頭は板の上に見える。投げる前の頭の模様と比べる。
     列は左から 7 / 4 / 2・8 / 1・5 / 3・9 / 6 / 10 */
  heads(Y,ref){
    const{w,h}=this,out=[];
    for(let i=0;i<7;i++){const c=ref?ref[i]:null;let x,py,W;
      if(c)({x,py,W}=c);else{const k=i-3,a=Math.abs(k),q=this.inv(19.5-k*5.64,60+a*.866);py=q[1];W=this.xr(py)-this.xl(py);x=q[0];
        if(this.cal){let b=19.5-k*5.64;for(let n=0;n<4;n++)b+=19.5-k*5.64-poly(this.cal,b-19.5);x=this.inv(b,60+a*.866)[0]}}
      const v=[],m=9,n=11,x0=x-W*.066,dx=W*.132/(m-1),y0=py-W*.37,dy=W*.17/(n-1);
      const at=(sh,sx)=>{const o=new Float32Array(m*n);for(let j=0;j<n;j++)for(let g=0;g<m;g++){const X=clamp(x0+g*dx+sx,0,w-2),Q=clamp(y0+j*dy+sh,0,h-2),a=X|0,b=Q|0,f=X-a,e=Q-b,p=b*w+a;o[j*m+g]=(Y[p]*(1-f)+Y[p+1]*f)*(1-e)+(Y[p+w]*(1-f)+Y[p+w+1]*f)*e}return o};
      const st=o=>{let s=0,q=0;for(const u of o){s+=u;q+=u*u}return[s/o.length,Math.sqrt(Math.max(0,q/o.length-(s/o.length)**2))]};
      if(!c){let best=null;for(let sx=-W*.03;sx<=W*.031;sx+=W*.01)for(let sh=-W*.04;sh<=W*.041;sh+=W*.01){const o=at(sh,sx);let I=0,O=0,ni=0,no=0;for(let j=2;j<n;j++)for(let g=0;g<m;g++)if(Math.abs(g-4)<2){I+=o[j*m+g];ni++}else if(g===0||g===8){O+=o[j*m+g];no++}let T=0;for(let g=3;g<6;g++)T+=o[g];const z=I/ni-O/no-.5*Math.max(0,T/3-O/no);if(!best||z>best.z)best={z,sh,sx,o}}
        const[mu,sd]=st(best.o);out.push({x:x+best.sx,py:py+best.sh,W,p:best.o,mu,sd,z:best.z})}
      else{let b=null;for(const sh of[-2,-1,0,1,2])for(const sx of[-1,0,1]){const o=at(sh*W*.012,sx*W*.01),[mu,sd]=st(o);let q=0;for(let i=0;i<o.length;i++)q+=(o[i]-mu)*(c.p[i]-c.mu);const cc=q/o.length/((sd*c.sd)||1);if(!b||cc>b.cc)b={cc,k:sd/(c.sd||1),sh}}out.push(b)}
    }return out;
  }
  /* 列に2本ある所（2・8 / 1・5 / 3・9）で、前のピンか、後ろのピンだけかを、頭の明るさで見分ける。
     ライトは手前ほど強く当たるので、後ろのピンは、同じ奥行きの7・10番（5番は4・6番）と同じ暗さに見える。
     rb＝後ろだけの時の明るさ（10本そろっていた時を1とする）。k＝今の明るさ。前か両方＝'f'、後ろだけ＝'b'、分からない＝'?' */
  dark(ref){const s=ref.map(c=>c.sd);return[0,0,(s[0]+s[6])/2/(s[2]||1),(s[1]+s[5])/2/(s[3]||1),(s[0]+s[6])/2/(s[4]||1),0,0]}
  lum(Y){const L=[];for(let i=0;i<(this.pts||[]).length;i+=9)L.push(Y[this.pts[i]]);return median(L)||0}
  backs(up,k,rb,ok=true){const one=[0,1,5,6].filter(i=>up[i]&&k[i]).map(i=>k[i]).sort((a,b)=>a-b),g=one.length?clamp(one[one.length>>1],.55,1.9):ok?1:0;
    return up.map((u,i)=>{if(!u||i<2||i>4||!k[i])return null;const r=rb[i];if(!g||!(r>.3&&r<.86))return'?';const t=Math.log(k[i]/g)/Math.log(r);return t<.38?'f':t>.62?'b':'?'})}
  /* 投げる前に立っていたピンの列を調べ、数え始める */
  watch(hit){
    this.pl=null;
    const m=new Uint8Array(this.w*this.h);for(let i=0;i<m.length;i++)m[i]=(this.bgY.lo[i]+this.bgY.hi[i])>>1;
    // 背景に、構えていた人の頭などが重なっている時がある。当たる少し前のコマの方がピンがはっきり見えれば、そちらを使う
    {const S=this.keep.filter(f=>f.t>hit-1.1&&f.t<hit-.32),L=S.filter((_,i)=>i%Math.ceil(S.length/7||1)===0).slice(0,7);if(L.length>=5){const y0=Math.max(0,Math.round(this.farY-this.farW*.7)),y1=Math.min(this.h,Math.round(this.farY+this.farW*.12)),q=m.slice(),v=[];for(let p=y0*this.w;p<y1*this.w;p++){v.length=0;for(const f of L){const z=f.Y[p];let j=v.length;while(j&&v[j-1]>z){v[j]=v[j-1];j--}v[j]=z}q[p]=v[v.length>>1]}
      const top=M=>Math.max(...this.heads(M).map(c=>c.z)),a=top(m),b=top(q);if(b>a*1.25+3)m.set(q)}}
    let bk=null,ref=this.heads(m),top=Math.max(...ref.map(c=>c.z)),be=ref.map((c,i)=>c.z>Math.max(14,top*[.22,.3,.4,.45,.4,.3,.22][i]));
    if(this.full){const rb=this.dark(this.full),H=this.heads(m,this.full),f=H.map((c,i)=>c.cc>.72&&c.k>Math.min(.5,rb[i]?.72*rb[i]:.5)&&c.k<2);bk=this.backs(f,H.map(c=>c.k),rb);if(f.filter(Boolean).length<be.filter(Boolean).length){this.full=null;bk=null}else be=f}   // 10本そろっていた時と比べる。合わなければ、カメラが動いたとみなす
    if(be.every(Boolean)&&top>30)this.full=ref;else if(this.full)ref=this.full;
    // 当たる直前のコマでの明るさを、1とする（背景の絵はなめらかになっていて、カメラの明るさも変わるため）
    const now=this.ring.filter(f=>f.t<hit-.1&&f.t>hit-2.4).slice(-6).map(f=>this.heads(f.Y,ref));if(now.length>2)ref.forEach((c,i)=>{const v=now.map(n=>n[i]).filter(n=>n.cc>.72).map(n=>n.k).sort((a,b)=>a-b);if(v.length>2&&(this.full===ref&&be.every(Boolean)))c.k0=v[v.length>>1]});
    const last=this.ring.filter(f=>f.t<hit-.1).slice(-4),lu=median(last.map(f=>this.lum(f.Y)));
    this.pw={lu,st:[],hit,ref,be,bk,rb:this.full?this.dark(ref):Array(7).fill(0),ok:top>30||!!this.full,A:[]};
  }
  count(F,ev,force){
    const P=this.pw,d=F?F.t-P.hit:9;if(F&&d>.4&&d<1.95){P.st.push([d,this.lum(F.Y)]);P.A.push([d,this.heads(F.Y,P.ref).map((c,i)=>{c.k/=P.ref[i].k0||1.19;const lo=Math.min(.5,P.rb[i]?.72*P.rb[i]:.5);return[c.cc>.72&&c.k>lo&&c.k<2,c.k>.5&&c.cc<=.72,c.k]})]);return}
    if(!force&&d<1.95)return;this.pw=null;
    const E=P.A.filter(a=>a[0]>=1.03),M=P.A.filter(a=>a[0]<.72),half=(L,i,j)=>L.length>0&&L.filter(a=>a[1][i][j]).length*2>L.length,cols=[];let sure=P.ok&&E.length>=5;
    const Q=E.length>=3?E:M.slice(-4);if(Q.length<3||!P.ok){ev.push({type:'pins',before:P.be,cols:null,sure:false,hit:P.hit});return}
    for(let i=0;i<7;i++){const up=P.be[i]&&half(Q,i,0);cols.push(up);if(half(Q,i,1)||(!up&&P.be[i]&&half(M.slice(-3),i,0)))sure=false}
    // カメラの明るさが変わった時は、明るさだけでは決めない
    const Z=P.st.filter(z=>z[0]>1),lz=median(Z.map(z=>z[1])),steady=Z.length>2&&P.lu>0&&[2,3,4].every(i=>!cols[i]||P.ref[i].k0)&&Math.abs(Math.log(lz/P.lu))<.09;
    const kk=cols.map((u,i)=>{if(!u)return 0;const v=Q.filter(a=>a[1][i][0]).map(a=>a[1][i][2]).sort((a,b)=>a-b);return+v[v.length>>1].toFixed(2)});
    const e={type:'pins',before:P.be,bb:P.bk,cols,bk:this.backs(cols,kk,P.rb,steady),kk,sure,hit:P.hit};ev.push(e);
    if(!force&&F&&cols.some(Boolean))this.pl={e,ref:P.ref,rb:P.rb,L:[],sky:null,S:[],up:cols.slice()};
  }
  /* ピンの頭のすぐ上の明るさ。片づけの機械が上から下りてくると変わる */
  sky(Y,ref){const{w,h}=this;return ref.map(c=>{let s=0,n=0;for(let j=0;j<4;j++)for(let i=-3;i<=3;i++){const x=Math.round(c.x+i*c.W*.022),y=Math.round(c.py-c.W*(.44+j*.03));if(x>=0&&x<w&&y>=0&&y<h){s+=Y[y*w+x];n++}}return n?s/n:0})}
  /* 数えたあとも、残ったピンをしばらく見続ける。転がってきたピンで、あとから倒れることがある */
  late(F,ev){
    const P=this.pl,d=F.t-P.e.hit;if(d>4.6){this.pl=null;return}
    const H=this.heads(F.Y,P.ref),z=this.sky(F.Y,P.ref),on=H.map((c,i)=>P.e.before[i]&&c.cc>.66&&c.k/(P.ref[i].k0||1.19)>Math.min(.45,P.rb[i]?.62*P.rb[i]:.45));
    if(!P.sky){P.S.push(z);if(P.S.length>=5)P.sky=z.map((_,i)=>median(P.S.map(q=>q[i])));}
    else if(z.filter((v,i)=>Math.abs(v-P.sky[i])>16).length>=4){this.pl=null;return}   // 機械が下りてきた。ここから先は、ピンが持ち上げられて消える
    P.L.push([d,on]);const Q=P.L.filter(q=>q[0]>d-.34);if(d<2.3||Q.length<4||Q[Q.length-1][0]-Q[0][0]<.22)return;
    const gone=P.up.map((u,i)=>u&&Q.every(q=>!q[1][i])),still=P.up.map((u,i)=>u&&!gone[i]&&Q.filter(q=>q[1][i]).length*2>Q.length);
    // 数えた時に「？」だった分は、落ち着いてからもう一度見て、同じならはっきりさせる
    if(!gone.some(Boolean)){if(!P.e.sure&&P.sky&&d>2.9&&P.up.every((u,i)=>u?still[i]:Q.every(q=>!q[1][i]))){P.e={...P.e,sure:true,late:true,d:+d.toFixed(2)};ev.push(P.e)}return}
    if(P.up.some((u,i)=>u&&!gone[i]&&!still[i]))return;                      // 見え方がまだ落ち着いていない
    if(!still.some(Boolean)&&gone.filter(Boolean).length>1){const T=gone.map((g,i)=>g?(P.L.filter(q=>q[1][i]).at(-1)||[1.95])[0]:null).filter(v=>v!=null);if(Math.max(...T)-Math.min(...T)<.2){this.pl=null;return}}   // 全部いっぺんに消えた時は、倒れたのではない
    // 最後の1本まで消えた時は、機械に持ち上げられただけかもしれない。少し待って、上から何も下りてこないことを確かめる
    if(!still.some(Boolean)){if(P.gt==null)P.gt=d;if(P.sky&&z.filter((v,i)=>Math.abs(v-P.sky[i])>9).length>=3){this.pl=null;return}if(d<P.gt+.55)return}
    P.up=still;const e=P.e;P.e={...e,cols:still,bk:e.bk&&e.bk.map((b,i)=>still[i]?b:null),kk:e.kk.map((k,i)=>still[i]?k:0),late:true,d:+d.toFixed(2)};ev.push(P.e);if(!still.some(Boolean))this.pl=null;
  }
  /* 奥ほど強く効く補正（手前は線のまま） */
  fix(b,ft){if(!this.cal)return b;const W=f=>{const[x,y]=this.inv(19.5,f);return[y,this.xr(y)-this.xl(y)]},[y,wd]=W(Math.min(ft,62)),[yf,wf]=W(60),[y0]=W(0),k=clamp((y0-y)/(y0-yf)*wf/wd,0,1.05);return b+k*(poly(this.cal,b-19.5)-b)}
  /* 1コマの中で、ボールらしい丸を最大10個さがす */
  candidates(F){
    const{w,h,cw,ch}=this,W1=w+1,{Y,C,L:T,G}=F,yl=this.bgY.lo,yh=this.bgY.hi,cl=this.bgC.lo,chh=this.bgC.hi;
    const out=[],X=this.fx;if(X){X.Y.set(Y);X.C.set(C);X.T.set(T);X.G.set(G);const p=X.p,g=this.guide;X.x.diff(w,h,p.Y,p.C,p.yl,p.yh,p.cl,p.ch,p.T,p.G,p.I,p.L);this.I=X.I;X.P.set([...g.fl,...g.fr,...g.bl,...g.br,this.farW,this.nearY]);const n=X.x.scan(w,h,p.I,p.L,p.P,p.O,4096);for(let i=0;i<n;i++)out.push({x:X.O[i*4],y:X.O[i*4+1],r:X.O[i*4+2],s:X.O[i*4+3]})}else{
    const I=this.I||(this.I=new Float64Array(W1*(h+1))),L=this.L||(this.L=new Float64Array(W1*(h+1)));
    for(let y=0;y<h;y++){let a=0,b=0;const cy=Math.min(ch-1,y>>1)*cw;for(let x=0;x<w;x++){
      const p=y*w+x,v=Y[p],q=(cy+Math.min(cw-1,x>>1))*2;
      const lo=T[yl[p]],hi=T[yh[p]],g=G[yh[p]];let d=1.5*(v>hi?v-hi:v<lo?lo-v:0);
      for(let k=0;k<2;k++){const u=C[q+k],a0=(cl[q+k]-128)*g+128,a1=(chh[q+k]-128)*g+128;d+=1.5*(u>a1?u-a1:u<a0?a0-u:0)}
      a+=d>36?1:d/36;b+=v;const o=(y+1)*W1+x+1;I[o]=I[o-W1]+a;L[o]=L[o-W1]+b}}
    const box=(S,x0,y0,x1,y1)=>{x0=clamp(Math.round(x0),0,w-1);x1=clamp(Math.round(x1),x0+1,w);y0=clamp(Math.round(y0),0,h-1);y1=clamp(Math.round(y1),y0+1,h);
      return(S[y1*W1+x1]-S[y0*W1+x1]-S[y1*W1+x0]+S[y0*W1+x0])/((x1-x0)*(y1-y0))};
    for(let y=Math.min(this.guide.bl[1],this.guide.br[1])-this.farW*.03;y<this.nearY;){
      const a=this.xl(y),b=this.xr(y),r=.1024*(b-a),st=Math.max(1,r/7);
      for(let x=Math.max(2,a);x<=Math.min(w-3,b);x+=st){
        const c=y-r,q=r*.68;
        const inn=(box(I,x-q,c-q,x+q,c+q)*2+box(I,x-r*.93,c-r*.33,x+r*.93,c+r*.33)+box(I,x-r*.33,c-r*.93,x+r*.33,c+r*.93))/4;
        if(inn<.22)continue;
        const ring=Math.max(box(I,x-r*1.55,c-r*.5,x-r*1.13,c+r*.4),box(I,x+r*1.13,c-r*.5,x+r*1.55,c+r*.4),box(I,x-r*.45,c-r*1.55,x+r*.45,c-r*1.13));
        const dk=(box(L,x-r*.5,y+r*.05,x+r*.5,y+r*.4)-box(L,x-q,c-q,x+q,c+q))/255;
        const s=inn-ring+.8*clamp(dk,-.25,.6);if(s>.2)out.push({x,y,r,s});
      }
      y+=Math.max(1,r/9);
    }}
    const cover=c=>{const I=this.I,W1=w+1,x0=clamp(Math.round(c.x-4*c.r),0,w-1),x1=clamp(Math.round(c.x+4*c.r),x0+1,w),y0=clamp(Math.round(c.y-7*c.r),0,h-1),y1=clamp(Math.round(c.y+c.r),y0+1,h);return(I[y1*W1+x1]-I[y0*W1+x1]-I[y1*W1+x0]+I[y0*W1+x0])/((x1-x0)*(y1-y0))};
    out.sort((a,b)=>b.s-a.s);const K=[];
    for(const c of out){if(K.length>=10)break;if(K.every(k=>Math.hypot(k.x-c.x,k.y-c.y)>k.r*.7))K.push(c)}
    for(const c of K){[c.b,c.ft]=this.map(c.x,c.y);c.n=Math.abs(this.map(c.x,c.y-1)[1]-c.ft)*1.6+.3;if(c.b<4||c.b>35)c.bg=cover(c)}
    return K;
  }
  /* ---------- ガター ----------
     溝の中（レーンの外、少し低い所）だけを見て、奥へ進むボールをさがす。レーンの上から落ちた分は、つなげて追う */
  gutK(F){
    const{w,h}=this,W1=w+1,I=this.I,K=[],box=(x0,y0,x1,y1)=>{x0=Math.round(x0);x1=Math.round(x1);y0=clamp(Math.round(y0),0,h-1);y1=clamp(Math.round(y1),y0+1,h);if(x0<0||x1>w||x1<=x0)return null;return(I[y1*W1+x1]-I[y0*W1+x1]-I[y1*W1+x0]+I[y0*W1+x0])/((x1-x0)*(y1-y0))};
    for(let g=0;g<2;g++){const b=g?43.7:-4.7,[xa,ya]=this.inv(b,3),[xb,yb]=this.inv(b,56);if(!(ya>yb))continue;const L=[];
      for(let y=yb;y<ya;){const x=xb+(xa-xb)*(y-yb)/(ya-yb),R=.1024*(this.xr(y)-this.xl(y));let m=null;
        for(const dr of[.25,.65,1.05])for(const dx of[-.5,-.25,0,.25,.5]){const X=x+dx*R,c=y-R+dr*R,q=R*.62,i0=box(X-q,c-q,X+q,c+q*.8);if(i0==null)continue;
          const up=box(X-R*.5,c-R*1.6,X+R*.5,c-R*1.15)??0,l=box(X-R*1.6,c-R*.5,X-R*1.15,c+R*.3)??0,q2=box(X+R*1.15,c-R*.5,X+R*1.6,c+R*.3)??0,v=i0-Math.max(up,(l+q2)/2,Math.min(l,q2))-.06*Math.abs(dx);if(!m||v>m.s)m={x:X,y,c,r:R,s:v}}
        if(m&&m.s>.22){m.ft=this.map(x,y)[1];m.g=g;m.n=Math.abs(this.map(x,y-1)[1]-m.ft)*1.6+.5;L.push(m)}y+=Math.max(1,R/6)}
      L.sort((a,b)=>b.s-a.s);let k=0;for(const c of L){if(k>=5)break;if(!K.some(z=>z.g===g&&Math.abs(z.y-c.y)<z.r*.8)){c.bg=box(Math.max(0,c.x-4*c.r),c.y-7*c.r,Math.min(w,c.x+4*c.r),c.y+c.r)??0;K.push(c);k++}}}
    return K;
  }
  gutter(F,ev){
    const t=F.t,K=this.gutK(F),Q=this.GH||(this.GH=[]);
    for(const c of K){c.t=t;c.v=c.s-.25;c.len=1;c.p=null;c.ln=null;c.f0=c.ft;c.u=22;
      for(let i=Q.length-1;i>=0;i--){const dt=t-Q[i].t;if(dt>.3)break;for(const d of Q[i].K){if(d.g!==c.g)continue;const df=c.ft-d.ft,ns=(c.n+d.n)*.8;if(df<7*dt-ns||df>46*dt+ns)continue;const al=Math.min(1,dt/.2),u=d.u*(1-al)+al*df/dt;if(d.len>5&&(u<6||u>48))continue;const v=d.v+c.s-.25-.05*dt*30;if(v>c.v){c.v=v;c.u=u;c.p=d;c.len=d.len+1;c.ln=d.ln;c.f0=d.f0}}}
      if(c.len<4)for(let i=this.H.length-1;i>=0;i--){const dt=t-this.H[i].t;if(dt>.42)break;if(dt<=0)continue;for(const d of this.H[i].K){if(d.v<.8||d.len<5||(c.g?d.b<33:d.b>6))continue;const df=c.ft-d.ft,ns=(c.n+d.n)*.8;if(df<6*dt-ns-1||df>46*dt+ns+2)continue;const v=d.v+c.s-.25;if(v>c.v){c.v=v;c.p=null;c.len=1;c.ln=d;c.f0=c.ft}}}
    }
    Q.push({t,K});while(Q.length&&Q[0].t<t-6)Q.shift();if(t<(this.gq||0))return false;
    for(const c of K){if(c.ft<40||c.len<7||(this.gp&&this.gp.c.v>=c.v))continue;const tr=c.ft-c.f0;if(tr<(c.ln?7:20))continue;this.gp={c,t}}
    const G=this.gp;if(!G)return false;const A=[];for(let c=G.c;c;c=c.p)A.unshift(c);let W=A.map(p=>1/(.5+p.ft/20)),q=null;for(let k=0;k<4;k++){q=polyfit(A.map(p=>p.t-A[0].t),A.map(p=>p.ft),W,1);if(!q)break;W=A.map(p=>{const e=Math.abs(poly(q,p.t-A[0].t)-p.ft)/(1+p.ft/22);return(e<1?1:1/(e*e*e))/(.5+p.ft/20)})}
    const no=()=>{this.gp=null;return false};if(!q||q[1]<8||q[1]>42)return t>G.t+.6?no():false;
    const est=A[0].t+(60-q[0])/q[1];if(t<est+.45)return false;
    const e=median(A.map(p=>Math.abs(poly(q,p.t-A[0].t)-p.ft))),sc=A.reduce((a,p)=>a+p.s,0)/A.length,fill=A.length/Math.max(1,this.GH.filter(z=>z.t>=A[0].t&&z.t<=A.at(-1).t).length);this.gdbg={e,sc,fill,bgs:A.filter((_,i)=>i%Math.ceil(A.length/8)===0).map(p=>p.ft.toFixed(0)+':'+p.bg.toFixed(2)).join(' '),n:A.length,f0:A[0].ft,f1:A.at(-1).ft,v:q[1],ln:!!G.c.ln};
    if((this.rdy!=null&&A[0].t-this.rdy<(this.lag?.4:2.5)&&(!this.lag||!G.c.ln))||(!G.c.ln&&A[0].ft<9)||e>4.2||sc<.42||fill<.55||median(A.map(p=>p.bg))>.27||this.impact(est,0)!=null||this.impact(est,39)!=null)return no();
    // 落ちる前にレーンの上を転がった分が、ボールらしい速さで、溝の中の速さとつながっているか（人の動きや、隣のレーンを拾わない）
    if(q[1]<11)return no();if(G.c.ln){const Y=[];for(let c=G.c.ln;c;c=c.p)Y.unshift(c);const y=Y.filter(p=>p.t>Y.at(-1).t-.6),g=y.length>3?polyfit(y.map(p=>p.t-y[0].t),y.map(p=>p.ft),y.map(()=>1),1):null,rs=g&&median(y.map(p=>Math.abs(poly(g,p.t-y[0].t)-p.ft)));if(!g||g[1]<13||g[1]>42||rs>1.6||q[1]/g[1]<.5||q[1]/g[1]>1.7||y.at(-1).ft-y[0].ft<3)return no()}
    const Z=[];for(let c=G.c.ln;c;c=c.p)Z.unshift(c);while(Z.length&&Z[0].ft<10.5)Z.shift();const sd=G.c.g?40.6:-1.6,fell=Z.length?(Z.at(-1).ft+A[0].ft)/2:A[0].ft<16?null:A[0].ft,P=[];
    const bL=Z.length>6?p=>{const N=Z.filter(z=>Math.abs(z.t-p.t)<.3),f=polyfit(N.map(z=>z.t-p.t),N.map(z=>z.b),N.map(z=>Math.max(.05,z.s)),1);return f?f[0]:p.b}:p=>p.b;
    const at=(o,b)=>{[o.x,o.y]=this.inv(b,o.ft);return o};for(const z of Z){const b=bL(z);P.push(at({t:z.t,ft:z.ft,b:clamp(this.fix(b,z.ft),0,39)},b))}for(const a of A)P.push(at({t:a.t,ft:clamp(poly(q,a.t-A[0].t),0,PIN_FT),b:sd},G.c.g?43.7:-4.7));
    const ts=P[0].t,out=[],px=[];let fm=0;for(const z of P){if(z.ft<fm)continue;fm=z.ft;out.push([+(z.t-ts).toFixed(3),+z.ft.toFixed(2),+z.b.toFixed(2)]);px.push([+z.t.toFixed(3),+z.x.toFixed(1),+z.y.toFixed(1)])}
    while(out.length>95)for(let i=out.length-2;i>0;i-=2){out.splice(i,1);px.splice(i,1)}
    const a15=Z.length&&Z[0].ft<17.5&&Z.at(-1).ft>15?Z.reduce((a,z)=>Math.abs(z.ft-15)<Math.abs(a.ft-15)?z:a):null;
    this.gp=null;this.GH=[];this.gq=t+1.2;if(out.length<6)return false;
    // すぐには決めない。投げる前の動きを拾っただけなら、このあと本当の球が転がってくる
    this.gw={t:Math.max(est,t)+(this.lag?1.2:1.3),e:{type:'shot',ok:true,gutter:G.c.g?2:1,fell:fell==null?null:+fell.toFixed(1),speed:clamp(q[1]*1.09728,6,48),arrowB:a15?clamp(this.fix(bL(a15),15),0,39):0,arrowOk:!!a15,entryB:G.c.g?39:0,impact:false,ruler:!!this.cal,p:out,px,start:ts,hit:est,mem:{cal:this.cal,full:this.full}}};return false;
  }
  gutEnd(ev){const G=this.gw;this.gw=this.gp=this.pend=this.pw=null;this.H=[];this.GH=[];this.quiet=this.gq=this.tp+1.2;ev.push(G.e);return true}
  /* 溝の動きが終わったあとも、レーンの上を7フィート以上進んだか */
  after(c,t){let a=c;while(a.p&&a.p.t>t)a=a.p;return a.t>t&&a.ft<26&&c.ft-a.ft>7}
  /* レーンの上を、奥へ転がり続けている球か */
  rolls(c){let a=c;while(a.p&&(c.t-a.t<.3||c.ft-a.ft<5)&&c.t-a.t<.9)a=a.p;const d=c.t-a.t,v=(c.ft-a.ft)/(d||1);if(d<.12||c.ft-a.ft<5||v<13||v>44)return false;let e=0,n=0;for(let p=c;p!==a;p=p.p){e+=Math.abs(a.ft+v*(p.t-a.t)-p.ft);n++}return e/n<1.1+c.ft*.02}
  /* 1コマ進める：候補をつなぎ、奥へ進む一番自然な道すじを育てる */
  step(F,ev){
    this.tone(F);const t=F.t,K=this.candidates(F),H=this.H;
    this.keep.push(F);while(this.keep.length&&(this.keep[0].t<t-3.6||this.keep.length>215))this.keep.shift();
    for(const c of K){
      c.t=t;c.v=c.ft<24?c.s-.25:-1e9;c.p=null;c.len=1;c.u=24;
      for(let g=H.length-1,sk=0;g>=0;g--,sk++){const dt=t-H[g].t;if(dt>.7)break;
        // 腕や体に一瞬かくれた球は、それまでの速さで進んだ所に出てきた時だけ、つなぐ
        if(dt>.34){for(const d of H[g].K){if(d.len<8||d.far||d.v<.6||c.ft-d.ft<5)continue;const df=c.ft-d.ft;if(df<13*dt||df>46*dt||Math.abs(c.b-d.b)>4+4*dt||!this.rolls(d))continue;let a=d;while(a.p&&d.t-a.t<.3)a=a.p;const u=(d.ft-a.ft)/(d.t-a.t||1);if(Math.abs(df-u*dt)>3+.14*u*dt)continue;const v=d.v+(c.s-.25)*this.dt-.35;if(v>c.v){c.v=v;c.p=d;c.len=d.len+1;c.u=u;c.far=true}}continue}
        for(const d of H[g].K){if(d.v<-1e8)continue;
        const df=c.ft-d.ft,ns=(c.n+d.n)*.8;if(df<9*dt-ns||df>46*dt+ns||Math.abs(c.b-d.b)>(c.ft<33?17:36)*dt+1.3)continue;
        const al=Math.min(1,dt/.16),u=d.u*(1-al)+al*df/dt;if(d.len>7&&(u<8||u>50))continue;   // 止まっているものは、ボールではない
        const v=d.v+(c.s-.25)*this.dt-sk*.06*this.dt-.012*Math.abs(c.b-d.b);if(v>c.v){c.v=v;c.p=d;c.len=d.len+1;c.u=u}}}
    }
    // 体にかくれて途中から出てきた球の道すじ（いつもの道すじとは別に持つ）
    for(const c of K){c.w=c.ft>=20&&c.ft<46&&c.b>2&&c.b<37?c.s-.25:-1e9;c.wp=null;c.wl=1;c.wu=24;
      for(let g=H.length-1;g>=0;g--){const dt=t-H[g].t;if(dt>.25)break;for(const d of H[g].K){if(!(d.w>-1e8))continue;const df=c.ft-d.ft,ns=(c.n+d.n)*.8;if(df<14*dt-ns||df>44*dt+ns||Math.abs(c.b-d.b)>15*dt+1.2)continue;const al=Math.min(1,dt/.16),u=d.wu*(1-al)+al*df/dt;if(d.wl>5&&(u<13||u>42))continue;   // 止まっているものは、つながない
        const v=d.w+(c.s-.25)*this.dt-.012*Math.abs(c.b-d.b);if(v>c.w){c.w=v;c.wp=d;c.wl=d.wl+1;c.wu=u}}}}
    if(this.tp!=null)this.dt=.8*this.dt+.2*clamp((t-this.tp)*30,.3,1.5);this.tp=t;
    H.push({t,K});while(H.length&&H[0].t<t-5)H.shift();
    if(this.pw)this.count(F,ev,false);else if(this.pl)this.late(F,ev);
    this.gutter(F,ev);
    if(this.gw){if(K.some(c=>c.v>1.2&&c.len>=8&&c.ft>14&&c.b>4&&c.b<35&&this.rolls(c)&&this.after(c,this.gw.e.px.at(-1)[0])))this.gw=null;else if(t>this.gw.t){this.gutEnd(ev);return}}
    if(t<this.quiet)return;
    // 転がっている途中の位置を知らせる
    let live=null;for(const c of K)if(c.v>1.2&&c.len>=6&&(!live||c.v>live.v))live=c;
    if(live){let a=live,k=0;while(a.p&&k<40&&live.t-a.t<.25){a=a.p;k++}const sp=(live.ft-a.ft)/(live.t-a.t||1);if(sp>10&&sp<45&&live.ft<58&&(live.ft>45?this.on>t-.4:live.b>.5&&live.b<35.8&&this.rolls(live)&&(this.on=t))&&!(this.pend&&this.pend.hit)){this.last={t,c:live};ev.push({type:'ball',t,ft:+live.ft.toFixed(2),b:+this.fix(live.b,live.ft).toFixed(2)})}}
    for(const c of K)if(c.ft>44&&c.v>1.5&&(!this.pend||c.v>this.pend.c.v)){let a=c,far=c.far;while(a.p){a=a.p;if(a.far)far=true}if(a.ft<24&&c.t-a.t>.6&&!(far&&t<(this.noFar||0))){this.pend=this.pend||{};this.pend.c=c}}
    if(this.pend)this.finish(ev,false);
    for(const c of K)if(c.ft>50&&c.w>2&&c.wl>=14&&(!this.tc||c.w>this.tc.w))this.tc=c;
    this.tail(ev,false);
  }
  /* 手前がかくれた投球：見えた所だけ測る（球速は後半・ピン手前の位置・入射角）。ピンが動いた時だけ出す */
  tail(ev,force){
    const e=this.te,now=this.tp;if(e&&(force||now>e.hit+1.6)){this.te=null;if(this.hitT==null||Math.abs(e.hit-this.hitT)>6){this.hitT=e.hit;this.quiet=now+1;this.pend=null;this.H=[];if(this.pw)this.count(null,ev,true);ev.push(e);this.watch(e.hit);e.mem={cal:this.cal,full:this.full}}}
    const c=this.tc;if(!c||(!force&&now<c.t+.5))return;this.tc=null;
    if((this.hitT!=null&&c.t<this.hitT+7)||this.te||(this.rdy!=null&&c.t-this.rdy<2))return;
    let P=[];for(let a=c;a;a=a.wp)P.unshift(a);if(P[0].ft<20)return;
    const t0=P[0].t,line=A=>{let W=A.map(p=>1/(.5+p.ft/20)),q=null;for(let k=0;k<4;k++){q=polyfit(A.map(p=>p.t-t0),A.map(p=>p.ft),W,1);if(!q)return null;W=A.map(p=>{const d=Math.abs(poly(q,p.t-t0)-p.ft)/(1+p.ft/22);return(d<1?1:1/(d*d*d))/(.5+p.ft/20)})}return q};
    const q=line(P);if(!q||q[1]<13||q[1]>40)return;const est=t0+(PIN_FT-q[0])/q[1];P=P.filter(p=>p.t<=est+.02);
    if(P.length<14||P.at(-1).ft-P[0].ft<17||P.at(-1).ft<52)return;
    const res=median(P.map(p=>Math.abs(poly(q,p.t-t0)-p.ft)));let W=P.map(p=>Math.max(.05,p.s)),bq=null;for(let k=0;k<5;k++){bq=polyfit(P.map(p=>p.t-est),P.map(p=>p.b),W,2);if(!bq)return;W=P.map(p=>{const d=Math.abs(poly(bq,p.t-est)-p.b);return Math.max(.05,p.s)*(d<.8?1:.64/(d*d))})}
    const br=median(P.map(p=>Math.abs(poly(bq,p.t-est)-p.b))),good=P.filter(p=>Math.abs(poly(bq,p.t-est)-p.b)<1.5).length/P.length;
    if(res>1.2||br>.9||good<.75)return;const hit=this.impact(est,poly(bq,0));if(hit==null)return;
    // いつもの投球と同じように、1コマずつ横位置を測り直す
    const ts=P[0].t,dt=hit-ts,ftAt=t=>poly(q,t-t0);let bAt=t=>poly(bq,Math.min(t,P.at(-1).t+.03)-est);
    const fine=this.refine(ftAt,bAt,ts,hit);if(fine.length>=Math.max(14,P.length*.6)){const b1=bAt;bAt=t=>{t=clamp(t,fine[0].t,fine.at(-1).t+.05);const hw=.17,A=fine.filter(p=>Math.abs(p.t-t)<hw*2.2);let W=null,s=null;for(let k=0;k<4;k++){W=A.map(p=>{const e=s?Math.abs(poly(s,p.t-t)-p.b):0;return Math.exp(-(((p.t-t)/hw)**2))*p.s*(e<.45?1:.2/(e*e))});const r=polyfit(A.map(p=>p.t-t),A.map(p=>p.b),W,A.length>=7?2:1);if(!r)break;s=r}return s?s[0]:b1(t)}}
    const N=40,out=[],px=[];for(let i=0;i<N;i++){const t=ts+dt*i/(N-1),ft=clamp(ftAt(t),0,PIN_FT),b=bAt(t),[x,y]=this.inv(b,ft);out.push([+(t-ts).toFixed(3),+ft.toFixed(2),+clamp(this.fix(b,ft),0,39).toFixed(2)]);px.push([+t.toFixed(3),+x.toFixed(1),+y.toFixed(1)])}
    const eB=out.at(-1)[2];if(eB<3||eB>36)return;
    this.te={type:'shot',ok:true,part:true,speed:q[1]*1.09728,arrowB:0,arrowOk:false,entryB:eB,impact:true,ruler:!!this.cal,first:P[0].ft,p:out,px,start:ts,hit};
  }
  /* 奥まで来た投球をまとめる。ピンに当たるのを待つ */
  finish(ev,force){
    const P=[];for(let c=this.pend.c;c;c=c.p)P.unshift(c);const now=this.tp,end=(e)=>{this.pend=null;this.H=[];this.quiet=now+1.2;if(this.hitT!=null&&(e.gutter?e.start<this.hitT+6:e.type==='miss'&&now<this.hitT+7))return;if(this.gw&&!(e.type==='shot'&&!e.gutter&&e.impact&&e.entryB>3&&e.entryB<36))return;ev.push(e);if(e.type==='shot'){this.te=this.tc=null;if(!e.gutter)this.hitT=e.hit;this.gp=this.gw=null;this.GH=[];this.gq=e.hit+7;if(this.pw)this.count(null,ev,true);this.watch(e.hit);e.mem={cal:this.cal,full:this.full}}};
    let pt=P.map(c=>({t:c.t,ft:c.ft,b:c.b,s:c.s,x:c.x,y:c.y,r:c.r})).filter(p=>p.ft>10.5);
    // 一直線に進む点だけを残す（投げた人の手足などを、はじめに拾った分を捨てる）
    const line=(A)=>{let bst=null;for(let i=0;i<A.length;i+=2)for(let j=i+4;j<A.length;j+=3){const dt=A[j].t-A[i].t;if(dt<.35)continue;const v=(A[j].ft-A[i].ft)/dt;if(v<13||v>42)continue;let n=0;for(const p of A)if(Math.abs(A[i].ft+v*(p.t-A[i].t)-p.ft)<1.4+p.ft*.05)n++;if(!bst||n>bst.n)bst={n,v,t:A[i].t,f:A[i].ft}}return bst};
    const L=line(pt.filter(p=>p.ft<54));if(L)pt=pt.filter(p=>p.ft>=54||Math.abs(L.f+L.v*(p.t-L.t)-p.ft)<2.2+p.ft*.07);
    for(let i=pt.length-1;i>0;i--)if(pt[i].t-pt[i-1].t>.25&&pt[i].ft<30&&!(L&&i>5&&pt[i-1].ft-pt[0].ft>2.5)){pt=pt.slice(i);break}
    const mid=pt.filter(p=>p.ft>13&&p.ft<48),q0=mid.length>7?polyfit(mid.map(p=>p.t-mid[0].t),mid.map(p=>p.ft),mid.map(p=>1/(.5+p.ft/20)),1):null;
    if(!q0||q0[1]<10){if(force||now>this.pend.c.t+1)end({type:'miss',code:'notfound'});return}
    const est0=mid[0].t+(PIN_FT-q0[0])/q0[1],before=pt.filter(p=>p.t<=est0),hit=before.length?this.impact(est0,before.at(-1).b):null;
    if(!force&&hit==null&&now<est0+.95)return;
    if(!force&&hit!=null&&now<hit+.04)return;
    const r=this.result(pt,hit);if(r.type==='miss'&&this.hidden){this.pend=null;this.noFar=now+1.5;return}   // かくれた分をつないでみたが、球ではなかった
    // レーンの端をなぞってガターに見えた時も、すぐには決めない。体が重なっていれば、投げる人の動きとみなす
    if(r.gutter){const B=P.filter(c=>c.bg!=null).map(c=>c.bg);if(B.length>3&&median(B)>.27){this.pend=null;this.H=[];this.quiet=now+.4;return}
      if(!force&&!(this.hitT!=null&&r.start<this.hitT+6)){this.pend=null;this.gp=null;this.GH=[];this.gq=now+1.2;this.gw={t:now+1.3,e:{...r,mem:{cal:this.cal,full:this.full}}};return}}
    end(r);
  }
  result(pt,hit){
    const fail=code=>({type:'miss',code});
    const cut=hit!=null?pt.findIndex(p=>p.t>hit+.01):pt.findIndex(p=>p.ft>=57)+3;if(cut>3)pt.length=Math.min(pt.length,cut);
    this.hidden=false;if(pt.length<10)return fail('notfound');
    // 途中でかくれた球は、そのあと長くはっきり見えて、ピンに当たった時だけ使う
    {let i=pt.length-1;while(i>0&&pt[i].t-pt[i-1].t<=.34)i--;if(i>0){this.hidden=true;const b=median(pt.slice(i).map(p=>p.b));if(hit==null||pt.length-i<14||pt.at(-1).ft-pt[i].ft<14||b<2||b>37)return fail('unsure');
      // かくれる前・あと・全体の速さが、そろっているか
      const sl=A=>{const q=polyfit(A.map(p=>p.t-A[0].t),A.map(p=>p.ft),A.map(()=>1),1);return q?q[1]:0},v2=sl(pt.slice(i)),vm=(pt.at(-1).ft-pt[0].ft)/(pt.at(-1).t-pt[0].t),jump=(pt[i].ft-pt[i-1].ft)/(pt[i].t-pt[i-1].t);if(!(vm>v2*.82&&vm<v2*1.25&&jump>v2*.75&&jump<v2*1.6))return fail('unsure')}else this.hidden=false}
    const t0=pt[0].t,fit=(anchor)=>{let W=pt.map(p=>p.ft<13||p.ft>60?0:1/(.5+p.ft/20)),q=null;
      for(let k=0;k<4;k++){const t=pt.map(p=>p.t-t0),v=pt.map(p=>p.ft),w=W.slice();if(anchor!=null){t.push(anchor-t0);v.push(PIN_FT);w.push(.05*W.reduce((a,b)=>a+b,0)+1)}
        q=polyfit(t,v,w,anchor!=null?2:1);if(!q)return null;W=pt.map(p=>{const e=Math.abs(poly(q,p.t-t0)-p.ft)/(1+p.ft/22);return(p.ft<13||p.ft>60?0:1)/(.5+p.ft/20)*(e<1?1:1/(e*e*e))})}return q};
    const q1=fit(null);if(!q1||q1[1]<12||q1[1]>42)return fail('speed');
    const est=t0+(PIN_FT-q1[0])/q1[1],tHit=hit??est,q=fit(tHit)||q1,ftAt=t=>poly(q,t-t0);
    // 横位置は、近くのコマの平均的な流れでなめらかにする
    let bAt=(t)=>{t=Math.min(t,pt.at(-1).t+.03);const A=pt.filter(p=>Math.abs(p.t-t)<.4);let W=A.map(p=>Math.exp(-(((p.t-t)/.18)**2))*Math.max(.05,p.s)),s=null;
      for(let k=0;k<3;k++){s=polyfit(A.map(p=>p.t-t),A.map(p=>p.b),W,A.length>=6?2:1);if(!s)break;W=A.map((p,i)=>{const e=Math.abs(poly(s,p.t-t)-p.b);return Math.exp(-(((p.t-t)/.18)**2))*Math.max(.05,p.s)*(e<.8?1:.64/(e*e))})}
      return s?s[0]:pt.reduce((a,p)=>Math.abs(p.t-t)<Math.abs(a.t-t)?p:a).b};
    let ts=t0;while(ts<tHit&&ftAt(ts)<11)ts+=.005;
    const b1=bAt;let fine=this.refine(ftAt,b1,ts,tHit),used=pt;
    // 当たる直前は、動き出したピンをボールとまちがえることがある。それまでの流れから急に外れた点は使わない
    {const Q=fine.filter(p=>p.t>tHit-.42&&p.t<tHit-.085);if(Q.length>5){let W=Q.map(p=>p.s*Math.exp((p.t-tHit)*4)),q=null;for(let k=0;k<4;k++){q=polyfit(Q.map(p=>p.t-tHit),Q.map(p=>p.b),W,1);if(!q)break;W=Q.map(p=>{const e=Math.abs(poly(q,p.t-tHit)-p.b);return p.s*Math.exp((p.t-tHit)*4)*(e<.6?1:.36/(e*e))})}if(q)fine=fine.filter(p=>p.t<=tHit-.085||Math.abs(p.b-poly(q,p.t-tHit))<1.4)}}
    if(fine.length>=Math.max(14,pt.length*.6)){used=fine;
      bAt=t=>{t=clamp(t,fine[0].t,fine.at(-1).t+.05);const hw=.17,A=fine.filter(p=>Math.abs(p.t-t)<hw*2.2);let W=null,s=null;for(let k=0;k<4;k++){W=A.map((p,i)=>{const e=s?Math.abs(poly(s,p.t-t)-p.b):0;return Math.exp(-(((p.t-t)/hw)**2))*p.s*(e<.45?1:.2/(e*e))});const q=polyfit(A.map(p=>p.t-t),A.map(p=>p.b),W,A.length>=7?2:1);if(!q)break;s=q}return s?s[0]:b1(t)}}
    const endOk=used.at(-1).t>tHit-.13;
    const N=60,out=[];for(let i=0;i<N;i++){const t=ts+(tHit-ts)*i/(N-1);out.push([+(t-ts).toFixed(3),+clamp(ftAt(t),0,PIN_FT).toFixed(2),+clamp(this.fix(bAt(t),ftAt(t)),0,39).toFixed(2)])}
    // 画像の中での通り道（動画に線を重ねる時に使う）
    const px=out.map(o=>{const t=ts+o[0],[x,y]=this.inv(bAt(t),clamp(ftAt(t),0,PIN_FT));return[+t.toFixed(3),+x.toFixed(1),+y.toFixed(1)]});
    // 着地まで、線を手前へのばす
    const bk=this.back(used.filter(p=>p.t>=ts-.05),ts);let t0b=ts;if(bk.length){const J=[...bk,...used.filter(p=>p.t>=ts&&p.t<ts+.3)],bs=t=>{const A=J.filter(p=>Math.abs(p.t-t)<.2),q=polyfit(A.map(p=>p.t-t),A.map(p=>p.b),A.map(p=>Math.exp(-(((p.t-t)/.11)**2))),1);return q?q[0]:A[0].b},fs=polyfit(bk.map(p=>p.t-ts),bk.map(p=>p.ft),bk.map(()=>1),bk.length>7?2:1),f1=out[0][1];
      t0b=bk[0].t;const m=Math.min(16,bk.length),E=[],Q=[];for(let i=0;i<m;i++){const t=t0b+(ts-t0b)*i/m,ft=Math.min(f1-.05,Math.max(0,fs?poly(fs,t-ts):bk[0].ft)),b=bs(t),[x,y]=this.inv(b,ft);if(E.length&&ft<=E.at(-1)[1])continue;E.push([+(t-t0b).toFixed(3),+ft.toFixed(2),+clamp(this.fix(b,ft),0,39).toFixed(2)]);Q.push([+t.toFixed(3),+x.toFixed(1),+y.toFixed(1)])}
      if(E.length){for(const o of out)o[0]=+(o[0]+ts-t0b).toFixed(3);out.unshift(...E);px.unshift(...Q)}else t0b=ts}
    let t15=ts;while(t15<tHit&&ftAt(t15)<15)t15+=.002;
    const speed=(PIN_FT-Math.max(15,ftAt(t15)))/(tHit-t15)*1.09728;let gap=0;for(let i=1;i<pt.length;i++)gap=Math.max(gap,pt[i].t-pt[i-1].t);
    const vel=t=>q[1]+2*(q[2]||0)*(t-t0),vr=vel(t15)/vel(tHit);
    const res=median(pt.filter(p=>p.ft>13&&p.ft<58).map(p=>Math.abs(ftAt(p.t)-p.ft)));
    // 着地より手前の線は消し、足りない時は着地まで伸ばす
    const land=this.landing(pt,t15,speed/1.09728*1.04);if(land!=null&&land<14){while(out.length>20&&out[1][1]<=land+.05){out.shift();px.shift()}if(out[0][1]>land+.4){const a=out[0],z=out.find(o=>o[1]>a[1]+3)||out[5],k=(z[2]-a[2])/((z[1]-a[1])||1),n=Math.max(1,Math.round((a[1]-land)/.8)),v=speed/1.09728,E=[],Q=[];for(let i=0;i<n;i++){const ft=land+(a[1]-land)*i/n,b=clamp(a[2]+k*(ft-a[1]),0,39),[x,y]=this.inv(b,ft);E.push([a[0]-(a[1]-ft)/v,+ft.toFixed(2),+b.toFixed(2)]);Q.push([+(px[0][0]-(a[1]-ft)/v).toFixed(3),+x.toFixed(1),+y.toFixed(1)])}out.unshift(...E);px.unshift(...Q)}
      const o0=out[0][0];t0b+=o0;for(const o of out)o[0]=+(o[0]-o0).toFixed(3)}
    const eg=b=>b<.9||b>38.1,tl=out.filter(o=>o[1]>38);if(speed>9&&speed<40&&pt[0].ft<=24&&res<3&&tl.length>8&&tl.filter(o=>eg(o[2])).length>tl.length*.8){const L=out.at(-1)[2]<19.5,k=out.findIndex((o,i)=>out.slice(i).every(z=>eg(z[2])));if(k>=0){for(let i=k;i<out.length;i++)out[i][2]=L?-1.6:40.6;return{type:'shot',ok:true,gutter:L?1:2,fell:out[k][1],speed,arrowB:this.fix(bAt(t15),15),ruler:!!this.cal,arrowOk:used[0].ft<17.5&&out[k][1]>16,entryB:L?0:39,p:out,impact:false,start:t0b,hit:tHit,px}}}
    // ピンの手前で落ちた分：ピンは動かず、最後はレーンの端より外にいる
    const bE=out.at(-1)[2];if(hit==null&&speed>10&&speed<36&&pt[0].ft<=24&&res<3&&eg(bE)){const L=bE<19.5,k=out.findIndex(o=>o[1]>20&&(L?o[2]<1:o[2]>38));if(k>0){for(let i=k;i<out.length;i++)out[i][2]=L?-1.6:40.6;return{type:'shot',ok:true,gutter:L?1:2,fell:out[k][1],speed,arrowB:this.fix(bAt(t15),15),ruler:!!this.cal,arrowOk:used[0].ft<17.5,entryB:L?0:39,p:out,impact:false,start:t0b,hit:tHit,px}}}
    if(this.rdy!=null&&pt[0].ft>16.5&&ts-this.rdy<3)return fail('unsure');   // 開始してすぐで、背景の準備が足りない時
    if(!(speed>12&&speed<48)||pt[0].ft>24||res>(this.hidden?1:3)||(hit==null&&(pt[0].ft>17||pt.at(-1).ft<50||res>1.5)))return fail('unsure');   // あやしい時は数字を出さない
    return{type:'shot',ok:true,speed,arrowB:this.fix(bAt(t15),15),ruler:!!this.cal,vr,first:pt[0].ft,arrowOk:used[0].ft<17.5,entryB:out.at(-1)[2],land,p:out,gap,res,impact:hit!=null&&endOk,start:t0b,hit:tHit,track:used,px,fine:used===fine};
  }
  /* 道すじが決まったあと、1コマずつ正確な横位置を測り直す */
  refine(ftAt,bAt,ts,te){
    // 奥の線が上下に少しずれていても追えるように、まず縦のずれを測り、次に横を細かく測る
    const A=this.trace(ftAt,bAt,ts,te,()=>0,.75,.19,3).filter(p=>p.s>.3);if(A.length<12)return this.trace(ftAt,bAt,ts,te,()=>0,.12,.12);
    let W=A.map(p=>p.s),q=null;for(let k=0;k<4;k++){q=polyfit(A.map(p=>p.t-ts),A.map(p=>p.dy/p.r),W,1);if(!q)break;W=A.map(p=>{const e=Math.abs(poly(q,p.t-ts)-p.dy/p.r);return p.s*(e<.15?1:.0225/(e*e))})}
    return this.trace(ftAt,bAt,ts,te,q?t=>clamp(poly(q,t-ts),-.7,.7):()=>0,.12,.12);
  }
  trace(ftAt,bAt,ts,te,off,span,sy,every=1){
    const{w,h}=this,Y1=this.bgY,C1=this.bgC,cw=this.cw,ch=this.ch;let pr=[];
    let nf=0;for(const F of this.keep){if(F.t<ts||F.t>te+.004||nf++%every)continue;
      const f=ftAt(F.t);let b=bAt(F.t);
      if(pr.length>=(every>1?4:8)){const A=pr.slice(-22),k=polyfit(A.map(p=>p.t-F.t),A.map(p=>p.b),A.map(p=>Math.exp((p.t-F.t)*5)*p.s),A.at(-1).t-A[0].t>.2?2:1);if(k)b=clamp(k[0],Math.max(-1,A.at(-1).b-3),Math.min(40,A.at(-1).b+3))}
      const[x0,y0]=this.inv(b,f),r=.1024*(this.xr(y0)-this.xl(y0)),R=Math.ceil(r*2.9)+2,n=2*R+1,X0=Math.round(x0)-R,d0=off(F.t)*r,Yc=y0-r,Y0=Math.round(Yc)-R;
      // まわりだけを、背景との差の地図にする
      const D=new Float32Array(n*n);for(let j=0;j<n;j++){const y=Y0+j;if(y<0||y>=h)continue;for(let i=0;i<n;i++){const x=X0+i;if(x<0||x>=w)continue;const p=y*w+x,v=F.Y[p],q=(Math.min(ch-1,y>>1)*cw+Math.min(cw-1,x>>1))*2;const lo=F.L[Y1.lo[p]],hi=F.L[Y1.hi[p]],g=F.G[Y1.hi[p]];let d=1.5*(v>hi?v-hi:v<lo?lo-v:0);for(let k=0;k<2;k++){const u=F.C[q+k],a0=(C1.lo[q+k]-128)*g+128,a1=(C1.hi[q+k]-128)*g+128;d+=1.5*(u>a1?u-a1:u<a0?a0-u:0)}D[j*n+i]=d>30?1:d/30}}
      const sc=(dx,dy)=>{let a=0,na=0,o=0,no=0;const cx=x0+dx-X0,cy=Yc+dy-Y0,m=Math.ceil(r*1.5),sp=r>26?3:r>13?2:1;for(let j=Math.max(0,Math.floor(cy-m));j<=Math.min(n-1,cy+r*.95);j+=sp)for(let i=Math.max(0,Math.floor(cx-m));i<=Math.min(n-1,cx+m);i+=sp){const q=Math.hypot(i-cx,j-cy)/r,v=D[j*n+i];if(q<=.96){a+=v;na++}else if(q>=1.1&&q<=1.45&&j<cy+r*.45){o+=v;no++}}return a/(na||1)-.8*o/(no||1)};
      const st=Math.max(.5,every>1?r/7:r/12),m=r*1.05,L=[];let bs=null;for(let dx=-m;dx<=m;dx+=st){let v=-9,by=0;for(let dy=-span;dy<=span+.001;dy+=sy){const u=sc(dx,d0+dy*r)-.05*Math.abs(dy);if(u>v){v=u;by=d0+dy*r}}v-=.12*Math.abs(dx)/r;L.push(v);if(!bs||v>bs.v)bs={v,dx,by,i:L.length-1}}
      if(bs.v<.18)continue;const a=L[bs.i-1],c=L[bs.i+1];let dx=bs.dx;if(a!=null&&c!=null&&a+c-2*bs.v<-1e-6)dx+=st*clamp((a-c)/(2*(a+c-2*bs.v)),-.5,.5);
      pr.push({t:F.t,dy:bs.by,b:this.map(x0+dx,y0)[0],s:clamp(bs.v,.1,1),ft:f,x:x0+dx,y:y0,r});
    }
    return pr;
  }
  /* 投げた瞬間まで、1コマずつさかのぼって追う。ボールが浮いている間（レーンに着く前）と、体に隠れた所で止める */
  /* 着地：ボールが床の上にあるはずの場所より、どれだけ高く見えるかを1コマずつ測り、落ちてくる動き（放物線）と合わせて、高さが0になる瞬間を求める */
  landing(pt,t15,V){
    const{w,h,cw,ch}=this,Y1=this.bgY,C1=this.bgC,N=pt.filter(p=>p.ft>12&&p.ft<19);if(N.length<3)return null;
    const o0=clamp(median(N.map(p=>p.ft-V*(p.t-t15)))-15,-1.5,1.5);let G=t=>15+o0+V*(t-t15);const bq=polyfit(N.map(p=>p.t-t15),N.map(p=>p.b),N.map(()=>1),1);if(!bq)return null;
    const track=()=>{const R=[];let hx=0,hh=0,miss=0,vh=0;
    for(let i=this.keep.length-1;i>=0;i--){const F=this.keep[i];if(!F.L||F.t>t15+.03)continue;const ft=G(F.t);if(ft<-4)break;
      const[x0,y0]=this.inv(clamp(poly(bq,F.t-t15),-2,41),ft),r=.1024*(this.xr(y0)-this.xl(y0));if(y0-r*8<0&&hh>7)break;
      const D=(X,Y)=>{X|=0;Y|=0;if(X<0||Y<0||X>=w||Y>=h)return-1;const p=Y*w+X,v=F.Y[p],c=(Math.min(ch-1,Y>>1)*cw+Math.min(cw-1,X>>1))*2,lo=F.L[Y1.lo[p]],hi=F.L[Y1.hi[p]],g=F.G[Y1.hi[p]];let d=1.5*(v>hi?v-hi:v<lo?lo-v:0);for(let q=0;q<2;q++){const u=F.C[c+q],a0=(C1.lo[c+q]-128)*g+128,a1=(C1.hi[c+q]-128)*g+128;d+=1.5*(u>a1?u-a1:u<a0?a0-u:0)}return d>36?1:d/36};
      const sc=(X,Y)=>{let a=0,na=0,o=0,no=0;for(let j=-7;j<=7;j++)for(let k=-7;k<=7;k++){const e=(j*j+k*k)/25;if(e>2)continue;const v=D(X+k*r/5,Y+j*r/5);if(v<0)continue;if(e<=.88){a+=v;na++}else if(e>1.25&&j<1.5){o+=v;no++}}return na<45||no<14?-1:a/na-.75*o/no};
      // 前のコマの高さと速さから、次の場所を予想して、そのまわりだけをさがす
      let m=[-9];const ph=hh+vh,a=Math.max(-.5,ph-1.3),b=ph+(R.length<4?1.6:1.3);for(let q=a;q<=b;q+=.15)for(let dx=hx-.6;dx<=hx+.61;dx+=.15){const v=sc(x0+dx*r,y0-r-q*r)-.03*Math.abs(dx-hx)-.02*Math.abs(q-ph);if(v>m[0])m=[v,dx,q]}
      if(m[0]<.4){if(++miss>2)break;hh+=vh;continue}miss=0;vh=clamp(.5*vh+.5*(m[2]-hh),-.9,.9);hx=m[1];hh=m[2];R.push([F.t,m[2]*.1085,m[0],F,x0+hx*r,y0-r-hh*r,r])}
    return R};
    const solve=R=>{
    this.fly=R;if(R.length<5)return null;const T=R.map(q=>q[0]),t0=T.at(-1),t1=T[0],lo=median(R.filter(q=>q[1]<.075).map(q=>q[1]));
    // 高さ＝u・s − ½g・s²（s＝着地までの残り時間）
    let best=null;for(let tl=t1-.02;tl>=t0+.03;tl-=.004)for(let u=.6;u<4;u+=.15){let e=0,n=0,k=0;for(const q of R){const z=tl-q[0];if(z>.3)continue;const y=z>0?Math.max(0,u*z-4.905*z*z):0;n++;e+=Math.min(.12,Math.abs(q[1]-lo-y));if(z>0&&y>.05)k++}if(k<2)continue;e/=n;if(!best||e<best.e)best={e,tl,u,k}}
    const flat=R.filter(q=>q[1]-lo<.05).length/R.length,mx=Math.max(...R.map(q=>q[1]-lo));this.flyFit=best&&{...best,mx,flat};
    if(best&&mx>.08&&best.e<.035){ // 着地した直後（0.15秒間）の接地点を直接測り、着地の瞬間へ少しだけ戻す
      const D=[];this.cir=[];   // 着いた後は小さくはねるので、使うのは着く直前と着いた瞬間だけ。直前のコマは、その時の高さの分を下げる
      for(const q of R){const z=best.tl-q[0];if(z>.07||z<-.012)continue;const c=this.circle(q[3],q[4],q[5],q[6]);if(!c)continue;const y=z>0?Math.max(0,best.u*z-4.905*z*z):0,f=this.map(c[0],c[1]+c[2]*(1+y/.1085))[1]+V*z;this.cir.push([q[0],...c,f]);D.push([Math.abs(z),f])}
      if(D.length<2)for(const q of R){const z=q[0]-best.tl;if(z<=.012||z>.036)continue;const c=this.circle(q[3],q[4],q[5],q[6]);if(c)D.push([z,this.map(c[0],c[1]+c[2])[1]-V*z-z*30])}
      D.sort((a,b)=>a[0]-b[0]);const g=G(best.tl),d=D.length?median(D.slice(0,4).map(q=>q[1])):null;this.flyFit.g=g;this.flyFit.d=d;return+Math.max(0,d!=null&&Math.abs(d-g)<4?d:g).toFixed(2)}
    // 浮いた所が無い：ファウルラインの近くまで、床の上を転がって見えていれば、その手前で着いている
    return flat>.85&&G(t0)<1?0:null};
    // 2通りで着地を求めて、手前の方を使う（奥の速さのままだと、実際より先に着いたことになりやすい）
    const R=track(),a=solve(R);let b=null;
    // 手前での球の進み方を、輪郭の下の端（床に触れる所）から測り直して、もう一度追う（手前と奥で速さの見え方が違う）
    {const Q=[];for(const q of R){const z=G(q[0]);if(z<4||z>15.5)continue;const c=this.circle(q[3],q[4],q[5],q[6]);if(c&&c[3]>.85)Q.push([q[0]-t15,this.map(c[0],c[1]+c[2])[1]])}
      const f=Q.length>9?polyfit(Q.map(q=>q[0]),Q.map(q=>q[1]),Q.map(()=>1),1):null;if(f&&f[1]>V*.7&&f[1]<V*1.25&&Math.abs(f[0]-15)<3){G=t=>f[0]+f[1]*(t-t15);V=f[1];b=solve(track())}}
    return a==null?b:b==null?a:Math.min(a,b)}
  /* ボールの輪郭：まわり全部で「内と外の差」が一番そろう円。背景との差と、明るさそのものの差の、はっきりした方を使う */
  circle(F,x0,y0,r){
    const{w,h,cw,ch}=this,Y1=this.bgY,C1=this.bgC,n=Math.ceil(r*2)+2,N=2*n+1,X0=Math.round(x0)-n,Z0=Math.round(y0)-n,A=new Float32Array(N*N),B=new Float32Array(N*N);
    for(let j=0;j<N;j++)for(let i=0;i<N;i++){const X=clamp(X0+i,0,w-1),Y=clamp(Z0+j,0,h-1),p=Y*w+X,v=F.Y[p],c=(Math.min(ch-1,Y>>1)*cw+Math.min(cw-1,X>>1))*2,lo=F.L[Y1.lo[p]],hi=F.L[Y1.hi[p]],g=F.G[Y1.hi[p]];let d=1.5*(v>hi?v-hi:v<lo?lo-v:0);for(let q=0;q<2;q++){const u=F.C[c+q],a0=(C1.lo[c+q]-128)*g+128,a1=(C1.hi[c+q]-128)*g+128;d+=1.5*(u>a1?u-a1:u<a0?a0-u:0)}A[j*N+i]=v;B[j*N+i]=d>36?1:d/36}
    const at=(M,x,y)=>{x=clamp(x-X0,0,N-1.01);y=clamp(y-Z0,0,N-1.01);const a=x|0,b=y|0,f=x-a,e=y-b,p=b*N+a;return(M[p]*(1-f)+M[p+1]*f)*(1-e)+(M[p+N]*(1-f)+M[p+N+1]*f)*e},K=24,S=[];for(let k=0;k<K;k++)S.push([Math.cos(k*Math.PI*2/K),Math.sin(k*Math.PI*2/K)]);
    const sc=(x,y,R)=>{const e=Math.max(1,R*.09);let s=0;for(const[c,z]of S){const a=R-e,b=R+e,a2=R-2*e,b2=R+2*e,y1=(at(A,x+c*a,y+z*a)+at(A,x+c*a2,y+z*a2)-at(A,x+c*b,y+z*b)-at(A,x+c*b2,y+z*b2))/2,d=(at(B,x+c*a,y+z*a)+at(B,x+c*a2,y+z*a2)-at(B,x+c*b,y+z*b)-at(B,x+c*b2,y+z*b2))/2;s+=Math.min(1,Math.max(Math.abs(y1)/24,d))}return s/K};
    let b=[-9];for(let R=.9;R<=1.121;R+=.04)for(let dy=-.36;dy<=.361;dy+=.09)for(let dx=-.27;dx<=.271;dx+=.09){const v=sc(x0+dx*r,y0+dy*r,R*r)-.25*Math.abs(R-1)-.04*Math.hypot(dx,dy);if(v>b[0])b=[v,dx,dy,R]}
    let[v,dx,dy,R]=b;for(const st of[.045,.022])for(let k=0;k<4;k++){let mv=false;for(const[a,c,e]of[[st,0,0],[-st,0,0],[0,st,0],[0,-st,0],[0,0,st/2],[0,0,-st/2]]){const q=sc(x0+(dx+a)*r,y0+(dy+c)*r,(R+e)*r)-.25*Math.abs(R+e-1)-.04*Math.hypot(dx+a,dy+c);if(q>v+1e-6){v=q;dx+=a;dy+=c;R+=e;mv=true}}if(!mv)break}
    return v>.38?[x0+dx*r,y0+dy*r,R*r,v]:null;
  }
  back(A,ts){
    const{w,h}=this,Y1=this.bgY,C1=this.bgC,cw=this.cw,ch=this.ch,Fs=this.keep.filter(F=>F.t<ts-.004&&F.t>ts-1.1&&F.L).reverse(),P=(this.air=false,A).slice(0,14).map(p=>({t:p.t,ft:p.ft,b:p.b})),out=[];let miss=0,far=0;if(P.length<6)return out;
    for(const F of Fs){
      const N=[...out.slice(-9),...P].sort((a,b)=>a.t-b.t).slice(0,15),q=polyfit(N.map(p=>p.t-F.t),N.map(p=>p.ft),N.map(()=>1),1),z=polyfit(N.map(p=>p.t-F.t),N.map(p=>p.b),N.map(()=>1),1);if(!q||!z)break;const f0=q[0],b0=clamp(z[0],-1,40);if(f0<-.6)break;
      const[x0,y0]=this.inv(b0,Math.max(-.3,f0)),r=.1024*(this.xr(y0)-this.xl(y0)),R=Math.ceil(r*2.1)+2,n=2*R+1,X0=Math.round(x0)-R,Yc=y0-r,Y0=Math.round(Yc)-R,st=Math.max(1,Math.round(r/9)),D=new Float32Array(n*n);
      for(let j=0;j<n;j+=st)for(let i=0;i<n;i+=st){const y=Y0+j,x=X0+i;if(y<0||y>=h||x<0||x>=w){D[j*n+i]=-1;continue}const p=y*w+x,v=F.Y[p],c=(Math.min(ch-1,y>>1)*cw+Math.min(cw-1,x>>1))*2,lo=F.L[Y1.lo[p]],hi=F.L[Y1.hi[p]],g=F.G[Y1.hi[p]];let d=1.5*(v>hi?v-hi:v<lo?lo-v:0);for(let k=0;k<2;k++){const u=F.C[c+k],a0=(C1.lo[c+k]-128)*g+128,a1=(C1.hi[c+k]-128)*g+128;d+=1.5*(u>a1?u-a1:u<a0?a0-u:0)}D[j*n+i]=d>36?1:d/36}
      const sc=(dx,dy)=>{let a=0,na=0,o=0,no=0;const cx=x0+dx-X0,cy=Yc+dy-Y0,m=Math.ceil(r*1.42);for(let j=0;j<n;j+=st){if(Math.abs(j-cy)>m)continue;for(let i=0;i<n;i+=st){if(Math.abs(i-cx)>m)continue;const v=D[j*n+i];if(v<0)continue;const e=Math.hypot(i-cx,j-cy)/r;if(e<=.94){a+=v;na++}else if(e>=1.12&&e<=1.4&&j<cy+r*.35){o+=v;no++}}}return na<20||no<12?-1:a/na-.75*o/no};
      let b=[-9,0,0];const e=r/6;for(let dy=-r*.6;dy<=r*.6;dy+=e)for(let dx=-r*.7;dx<=r*.7;dx+=e){const v=sc(dx,dy)-.1*Math.hypot(dx,dy)/r;if(v>b[0])b=[v,dx,dy]}
      const X=x0+b[1],Y=y0+b[2],[bb,ft]=this.map(X,Y),dF=ft-f0;if(b[0]>.35&&dF>5)far++;
      if(b[0]<.42||dF>5){if(++miss>2||far>1){this.air=far>0;break}continue}
      if(out.length>1&&dF>Math.max(1.1,(q[1]||25)*.045)){if(++miss>1){this.air=true;break}continue}   // 予想より奥に見える＝浮いている
      if(ft<-1.2)break;miss=0;out.push({t:F.t,ft:Math.max(0,ft),b:bb,x:X,y:Y});
    }
    out.reverse();while(out.length>2&&out[1].ft<out[0].ft)out.shift();return out.length>=3?out:[];
  }
  /* ピンが動き出したコマ（ボールと反対側のピンで見る） */
  /* コマが抜けた間に当たった時は、ピンの動きの大きさから、いつ当たったかを見積もる */
  early(i){const m=this.M[i],a=this.M[i-1];if(!a)return m[0];const g=m[0]-a[0];return g<.045?m[0]:m[0]-clamp(.0026*(Math.max(m[1],m[2])-5),.25*g,Math.min(.12,.9*g))}
  impact(est,b){
    const k=b<19.5?1:2,M0=this.M.filter(m=>m[1]+m[2]>.4),M=M0.length>this.M.length*.5?M0:this.M,pre=M.filter(m=>m[0]>est-1.3&&m[0]<est-.35).map(m=>m[k]);if(pre.length<5)return null;
    const base=median(pre),sd=1.5*median(pre.map(v=>Math.abs(v-base))),th=base+Math.max(2.5,6*sd,.3*base);
    for(let i=0;i<M.length-2;i++)if(M[i][0]>est-.3&&M[i][0]<est+.9&&M[i][k]>th&&M[i+1][k]>th&&M[i+2][k]>th)return this.early(this.M.indexOf(M[i]));
    // 見つからない時は、当たる直前だけの静けさとくらべて、はっきり大きい動きをさがす
    const q=M.filter(m=>m[0]>est-.75&&m[0]<est-.12);if(q.length<6)return null;
    for(const j of[k,3-k]){const v=q.map(m=>m[j]),b0=median(v),s0=1.5*median(v.map(x=>Math.abs(x-b0))),t0=b0+Math.max(8,5*s0,.8*b0);for(let i=0;i<M.length-2;i++)if(M[i][0]>est-.15&&M[i][0]<est+.5&&M[i][j]>t0&&M[i+1][j]>t0*.8&&M[i+2][j]>t0*.6)return this.early(this.M.indexOf(M[i]))}
    return null;
  }
}
function warp(A,w,h,c,sx,sy){
  const o=new Uint8Array(A.length),ix=Math.floor(sx),iy=Math.floor(sy),fx=Math.round((sx-ix)*64),fy=Math.round((sy-iy)*64),a=(64-fx)*(64-fy),b=fx*(64-fy),d=(64-fx)*fy,e=fx*fy;
  for(let y=0;y<h;y++){const y0=clamp(y+iy,0,h-1)*w,y1=clamp(y+iy+1,0,h-1)*w;for(let x=0;x<w;x++){const x0=clamp(x+ix,0,w-1),x1=clamp(x+ix+1,0,w-1);
    for(let q=0;q<c;q++)o[(y*w+x)*c+q]=(A[(y0+x0)*c+q]*a+A[(y0+x1)*c+q]*b+A[(y1+x0)*c+q]*d+A[(y1+x1)*c+q]*e+2048)>>12}}
  return o;
}
/* ---------- スパット（▲）で線を直す ----------
   ▲は、真ん中がファウルラインから約15.8フィート、外へ1つごとに約0.5フィート手前。床の映り込みとまぎれないよう、
   上から見た絵にして、上下左右のどちらから見ても暗い（明るい）点だけをさがし、7つの並びと合わせる */
const ARROW=[34.5,29.5,24.5,19.5,14.5,9.5,4.5].map((b,i)=>[b,15.8-Math.abs(i-3)*.5]);
function findArrows(L,w,h,g){ // L＝白黒の絵（Uint8Array）の一覧、g＝その絵の中の線
  const inv=homography([[39,0],[0,0],[39,FAR_FT],[0,FAR_FT]],[g.fl,g.fr,g.bl,g.br]);if(!inv)return null;
  const PX=8,PY=24,F1=20,W=39*PX,H=11*PY,T=new Float32Array(W*H),OK=new Uint8Array(W*H),v=[];
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const[X,Y]=inv(39-(x+.5)/PX,F1-(y+.5)/PY);if(X<0||Y<0||X>=w-1||Y>=h-1)continue;const a=X|0,b=Y|0,f=X-a,e=Y-b,q=b*w+a;v.length=0;for(const I of L)v.push((I[q]*(1-f)+I[q+1]*f)*(1-e)+(I[q+w]*(1-f)+I[q+w+1]*f)*e);v.sort((m,n)=>m-n);T[y*W+x]=v[v.length>>1];OK[y*W+x]=1}
  const S=new Float64Array((W+1)*(H+1));for(let y=0;y<H;y++){let r=0;for(let x=0;x<W;x++){r+=T[y*W+x];S[(y+1)*(W+1)+x+1]=S[y*(W+1)+x+1]+r}}
  const box=(x,y,bw,bh)=>{const x0=clamp(x-bw,0,W-1),x1=clamp(x+bw+1,1,W),y0=clamp(y-bh,0,H-1),y1=clamp(y+bh+1,1,H);return(S[y1*(W+1)+x1]-S[y0*(W+1)+x1]-S[y1*(W+1)+x0]+S[y0*(W+1)+x0])/((x1-x0)*(y1-y0))};
  const D=new Float32Array(W*H),B=new Float32Array(W*H),A=[];for(let y=0;y<H;y++)for(let x=0;x<W;x++){if(!OK[y*W+x])continue;const c=box(x,y,2,5),n=[box(x-8,y,1,5),box(x+8,y,1,5),box(x,y-14,2,2),box(x,y+14,2,2)];D[y*W+x]=Math.max(0,Math.min(...n)-c);B[y*W+x]=Math.max(0,c-Math.max(...n));A.push(Math.max(D[y*W+x],B[y*W+x]))}
  if(A.length<W*H*.35)return null;A.sort((a,b)=>a-b);const sd=A[Math.floor(A.length*.8)]+1.2,R=[];
  for(const M of[D,B])for(let f=-3.4;f<=2.21;f+=.08)for(let b=-1.5;b<=1.51;b+=.125){const q=[];for(const[bb,ft]of ARROW){const x=Math.round((39-bb-b)*PX),y=Math.round((F1-ft-f)*PY);if(x>=0&&x<W&&y>=0&&y<H&&OK[y*W+x])q.push(Math.min(3,M[y*W+x]/sd))}if(q.length<4)continue;q.sort((m,n)=>n-m);const k=Math.max(4,Math.min(5,q.length-1));let s=0;for(let i=0;i<k;i++)s+=q[i]||0;R.push([s/k-Math.max(0,5-q.length)*.2,f,b,M])}
  if(!R.length)return null;R.sort((a,b)=>b[0]-a[0]);const t=R[0],o=R.find(r=>r[3]!==t[3]||Math.abs(r[1]-t[1])>.7||Math.abs(r[2]-t[2])>1),gap=t[0]-(o?o[0]:0);
  // 見つけた点の中心を、1つずつ細かく求める
  const P=[];for(const[bb,ft]of ARROW){const x0=Math.round((39-bb-t[2])*PX),y0=Math.round((F1-ft-t[1])*PY);let m=0,mx=0,my=0;for(let y=y0-10;y<=y0+10;y++)for(let x=x0-5;x<=x0+5;x++){if(x<0||y<0||x>=W||y>=H)continue;const z=t[3][y*W+x];if(z>m){m=z;mx=x;my=y}}if(m>sd*1.8)P.push([F1-(my+.5)/PY-ft,39-(mx+.5)/PX-bb])}
  return{score:t[0],gap,n:P.length,ft:P.length?median(P.map(p=>p[0])):t[1],b:P.length?median(P.map(p=>p[1])):t[2]};
}
/* ▲の場所に合うように、奥の線（ピンのすぐ手前なので、ずれやすい）を先に直し、足りない分だけ手前の線を動かす */
function arrowFix(L,w,h,g){
  const r=findArrows(L,w,h,g);if(!r||r.score<2.25||r.gap<.45||r.n<4)return{...r,ok:false};
  const G=structuredClone(g),ax=q=>{const i=homography([[39,0],[0,0],[39,FAR_FT],[0,FAR_FT]],[q.fl,q.fr,q.bl,q.br]);return i&&(ft=>i(19.5,ft)[1])},f0=ax(G),ya=f0(15.8+r.ft);
  const on=(a,b,y)=>{const k=(y-a[1])/(b[1]-a[1]);return[a[0]+(b[0]-a[0])*k,y]};
  const slide=(q,far,d)=>{const o=structuredClone(q);if(far){o.bl=on(q.fl,q.bl,q.bl[1]+d);o.br=on(q.fr,q.br,q.br[1]+d)}else{o.fl=on(q.bl,q.fl,q.fl[1]+d);o.fr=on(q.br,q.fr,q.fr[1]+d)}return o};
  // 奥：0〜2.5フィート先にあるとみて、一番合う量
  let best=null;const fw=G.br[0]-G.bl[0],err=q=>{const f=ax(q);return f?f(15.8)-ya:1e9},y58=f0(58);
  for(let F=57.6;F<=60.6;F+=.1){const h0=f0(0),a=f0(1e7),d=(y58-a)*F/((h0-a)-(y58-a)),y=a+(h0-a)*d/(58+d),q=slide(G,true,y-y58),e=Math.abs(err(q))+.004*fw*Math.abs(F-59.3);if(!best||e<best.e)best={e,q,F}}
  let q=best.q,lo=-fw*.25,hi=fw*.25;const e0=err(slide(q,false,lo)),e1=err(slide(q,false,hi));if(e0*e1<0){for(let i=0;i<30;i++){const m=(lo+hi)/2;if(err(slide(q,false,m))*e0>0)lo=m;else hi=m}const m=clamp((lo+hi)/2,-fw*.09,fw*.09);q=slide(q,false,m);r.near=m/fw}
  if(Math.abs(err(q))>Math.max(1.5,Math.abs(f0(15.4)-f0(15.8))*.9))return{...r,ok:false,clash:r.score>2.6&&r.n>=5};
  // 横のずれ（1枚くらいまで）
  if(Math.abs(r.b)<1.3){const i=homography([[39,0],[0,0],[39,FAR_FT],[0,FAR_FT]],[q.fl,q.fr,q.bl,q.br]),p0=i(19.5,15.8),p1=i(19.5+r.b,15.8),y0=(q.fl[1]+q.fr[1])/2,yf=(q.bl[1]+q.br[1])/2,d=(p1[0]-p0[0])*(y0-yf)/(p0[1]-yf);q.fl[0]+=d;q.fr[0]+=d}
  return{...r,ok:true,F:best.F,guide:q};
}
/* ---------- レーンの角を自動でさがす ----------
   隣のレーンも含めて、レーンの線はすべて奥の1点（消失点）に集まる。その点を見つけ、画面の中央に近いレーンを選ぶ。 */
function detectLane(rgba,W,H,seed){
  const Y0=new Float32Array(W*H);for(let i=0,j=0;i<W*H;i++,j+=4)Y0[i]=(rgba[j]*77+rgba[j+1]*150+rgba[j+2]*29)/256;
  // カメラの傾き：横に長い線（ピンの上の看板など）の角度から求め、まっすぐに直してからさがす
  const B=new Float32Array(141);for(let y=Math.floor(H*.15);y<H*.8;y+=2)for(let x=3;x<W-3;x+=2){const q=y*W+x,gx=Y0[q+1]-Y0[q-1]+.5*(Y0[q+1-W]-Y0[q-1-W]+Y0[q+1+W]-Y0[q-1+W]),gy=Y0[q+W]-Y0[q-W]+.5*(Y0[q+W-1]-Y0[q-W-1]+Y0[q+W+1]-Y0[q-W+1]),m=Math.hypot(gx,gy);
    if(m<50)continue;const a=-Math.atan(gx/gy)*57.296;if(Math.abs(a)<6.9)B[Math.round((a+7)*10)]+=Math.min(m,120)}
  let ra=0,rb=-1;for(let i=6;i<135;i++){let v=0;for(let k=-5;k<=5;k++)v+=B[i+k]*(1-Math.abs(k)/6);if(v>rb){rb=v;ra=i}}
  const an=(ra/10-7)/57.296,cs=Math.cos(an),sn=Math.sin(an),cx=W/2,cy=H/2;let Y=Y0;
  if(Math.abs(an)>.004){Y=new Float32Array(W*H);for(let y=0;y<H;y++)for(let x=0;x<W;x++){const X=clamp(cx+(x-cx)*cs-(y-cy)*sn,0,W-1.01),Z=clamp(cy+(x-cx)*sn+(y-cy)*cs,0,H-1.01),a=X|0,b=Z|0,f=X-a,g=Z-b,q=b*W+a;Y[y*W+x]=(Y0[q]*(1-f)+Y0[q+1]*f)*(1-g)+(Y0[q+W]*(1-f)+Y0[q+W+1]*f)*g}}
  // 前に合わせた線があれば、そこも調べる（ピンが残り少ない時や、隠れている時のため）
  const un=q=>{const x=q[0]*W-cx,y=q[1]*H-cy;return[cx+x*cs+y*sn,cy-x*sn+y*cs]},gs=detectStraight(Y,W,H,seed&&{bl:un(seed.bl),br:un(seed.br)});if(!gs.length)return null;
  const n=q=>{const x=q[0]-cx,y=q[1]-cy;return[(cx+x*cs-y*sn)/W,(cy+x*sn+y*cs)/H]};
  const out=gs.map(g=>({fl:n(g.fl),fr:n(g.fr),bl:n(g.bl),br:n(g.br),quality:g.quality,score:g.score,pins:g.pins,ra:g.ra}));out[0].lanes=out.slice(0,6).map(g=>({...g}));return out[0];
}
function detectStraight(Y,W,H,seed){
  const D=Math.max(W,H),at=(x,y)=>{x=clamp(x,0,W-1.01);y=clamp(y,0,H-1.01);const a=x|0,b=y|0,fx=x-a,fy=y-b,p=b*W+a;return(Y[p]*(1-fx)+Y[p+1]*fx)*(1-fy)+(Y[p+W]*(1-fx)+Y[p+W+1]*fx)*fy},nn=(x,y)=>Y[(y|0)*W+(x|0)];
  // 1) ピン：等間隔の白い縦じま7本と、その間の暗がり。wはレーンの幅、yは奥の線の高さ
  const comb=(get,cx,y,w)=>{let mn=0,mb=0,lo=999;for(const h of[.11,.17]){const v=y-w*h;for(let k=-3;k<=3;k++){const u=get(cx+w*.134*k,v);mn+=u;if(u<lo)lo=u}for(let k=-3;k<=2;k++)mb+=get(cx+w*.134*(k+.5),v)}
    mn/=14;mb/=12;return(mn-mb)*.55+(lo-mb)*.45};
  let C=[];const w0=D*.04,w1=Math.min(W*.42,D*.26);
  for(let w=w0;w<w1;w*=1.07)for(let y=Math.max(H*.2,w*.3);y<H*.8;y+=Math.max(2,w*.035))for(let cx=w*.45;cx<W-w*.45;cx+=Math.max(1,w*.022)){const v=comb(nn,cx,y,w);if(v>26)C.push([v,cx,y,w])}
  C.sort((a,b)=>b[0]-a[0]);const K=[];for(const c of C){if(K.length>=7)break;if(K.every(k=>Math.hypot(k[1]-c[1],k[2]-c[2])>k[3]*.45))K.push(c)}
  const all=[];
  for(let[v,cx,y,w]of K){
    for(const f of[.03,.015,.007])for(let n=0;n<5;n++){let mv=false;for(const[a,b,c]of[[f,0,0],[-f,0,0],[0,f,0],[0,-f,0],[0,0,f],[0,0,-f]]){const q=comb(at,cx+a*w,y+b*w,w*(1+c));if(q>v){v=q;cx+=a*w;y+=b*w;w*=1+c;mv=true;break}}if(!mv)break}
    if(v<30)continue;
    // 2) 奥の線：ピンのすき間の暗がりから、レーンの板へ変わる高さ
    const lo=q=>{const A=[];for(let i=1;i<24;i++)A.push(at(cx+w*(-.44+.88*i/24),q));A.sort((a,b)=>a-b);return A[2]};let far=null;
    for(let q=y+w*.22;q>y-w*.2;q-=.5){let dn=0,up=255;for(let k=0;k<5;k++)dn+=lo(q+k*w*.012+.5)/5;for(let k=1;k<=4;k++)up=Math.min(up,lo(q-k*.8));if(dn-up>13&&up<dn*.6){let bq=q,bd=-1;for(let e=q+1;e>q-w*.05-2;e-=.5){const d=lo(e+1.2)-lo(e-1.2);if(d>bd){bd=d;bq=e}}far={d:dn-up,y:bq};break}}
    if(!far)continue;
    // カメラがふつうの位置の場合と、ずっと後ろの場合の両方で考え、証拠がはっきり強い時だけ「後ろ」を選ぶ
    const near=lane(at,W,H,D,cx-w/2,cx+w/2,far.y-.5,w,.257),back=lane(at,W,H,D,cx-w/2,cx+w/2,far.y-.5,w,.335);const L=back&&(!near||back.q>near.q+MARGIN)?back:near;if(!L)continue;
    L.pins=v;L.quality=L.q;if(L.q>=QMIN)all.push(L);
  }
  // 同じレーンを二重に数えない。良い順に返す
  const mid=L=>{let mx=0,mc=0;for(let i=0;i<=8;i++){const a=clamp(L.bl[0]+(L.fl[0]-L.bl[0])*i/8,0,W),b=clamp(L.br[0]+(L.fr[0]-L.br[0])*i/8,0,W);if(b>a){mx+=(a+b)/2;mc++}}return mx/(mc||1)},
    rate=L=>{L.score=L.q*(.5+Math.min(1,(L.pins||0)/70))*Math.exp(-(((mid(L)-W/2)/(D*.17))**2))},
    uniq=A=>{const one=[];for(const L of A)if(one.every(o=>Math.abs((o.bl[0]+o.br[0]-L.bl[0]-L.br[0])/2)>(o.br[0]-o.bl[0])*.6||Math.abs(o.bl[1]-L.bl[1])>(o.br[0]-o.bl[0])*.6))one.push(L);return one};
  all.forEach(rate);all.sort((a,b)=>b.score-a.score);let one=uniq(all);
  if(seed){const w=seed.br[0]-seed.bl[0],x=(seed.br[0]+seed.bl[0])/2,y=(seed.br[1]+seed.bl[1])/2;if(w>D*.03&&y>H*.05&&!one.some(o=>Math.abs((o.bl[0]+o.br[0])/2-x)<w*.6)){let b=null;for(const d of[0,-.05,.05]){const N=lane(at,W,H,D,x-w/2,x+w/2,y+d*w,w,.257);if(N&&(!b||N.q>b.q))b=N}if(b&&b.q>=QMIN+.8){b.quality=b.q;b.pins=26;one.push(b)}}}
  if(!one.length)return one;
  one.push(...beside(at,W,H,D,one));one.forEach(rate);one.forEach(rate);one.sort((a,b)=>b.score-a.score);return one;
}
/* ピンが少ないレーンや、ピンが隠れたレーンは、上のやり方では見つからない。
   見つかったレーンの隣には、同じ幅・同じ消失点のレーンがある。そこに縁の線があるかを調べる */
function beside(at,W,H,D,one){
  const out=[],has=(x,w)=>[...one,...out].some(o=>Math.abs((o.bl[0]+o.br[0])/2-x)<w*.6);
  for(const L of one.slice().sort((a,b)=>b.q-a.q).slice(0,3)){
    const yf=L.bl[1],w=L.br[0]-L.bl[0],c=(L.bl[0]+L.br[0])/2,n=W,C=new Float32Array(n+1);
    // 奥の線の上（ピンの後ろの暗がり）と下（板）の明るさの差。溝や仕切りでは小さい
    for(let x=0;x<n;x++){let a=0,b=0;for(const e of[.05,.08,.11])a+=at(x,yf-w*e);for(const e of[.05,.08,.11])b+=at(x,yf+w*e);C[x+1]=C[x]+clamp((b-a)/3,-20,90)}
    const m=(a,b)=>{a=clamp(Math.round(a),0,n);b=clamp(Math.round(b),0,n);return b>a?(C[b]-C[a])/(b-a):0};
    for(const side of[-1,1]){let B=null;for(let q=1.3;q<=1.8;q+=.01){const x=c+side*q*w;if(x<w*.4||x>W-w*.4||has(x,w))continue;const v=m(x-w*.48,x+w*.48)-.5*(m(x-w*.7,x-w*.53)+m(x+w*.53,x+w*.7));if(!B||v>B[0])B=[v,x]}
      if(!B||B[0]<9)continue;const n1=lane(at,W,H,D,B[1]-w/2,B[1]+w/2,yf,w,.257),n2=lane(at,W,H,D,B[1]-w/2,B[1]+w/2,yf,w,.335),N=n2&&(!n1||n2.q>n1.q)?n2:n1;if(N&&N.q>=QMIN+.8){N.quality=N.q;N.pins=26;out.push(N)}}}
  return out;
}
const QMIN=2.6,ST=2,K1=[1,1.4,1,.5,1,1.5],MARGIN=1.1;
/* 奥の左右の角から、レーンの縁をたどる */
function lane(at,W,H,D,xl,xr,yf,w,RC){
  const N=Math.min(Math.floor((H-3-yf)/1.5),Math.floor(D*.4/1.5)),st=1.5;if(N<20)return null;
  // u＝1画素下がるごとの横の進み。線の両側の明るさの差を、奥から順にためておく
  const ray=(x0,u,sg)=>{const S=new Float32Array(N+1),P=new Float32Array(N+1),M=new Float32Array(N+1),C=new Float32Array(N+1),l=Math.hypot(u,1);
    for(let i=1;i<=N;i++){const dy=i*st+1,x=x0+u*dy,y=yf+dy,g=.9+dy*.011*820/D,nx=g/l,ny=-u*g/l;let d=0,c=0;if(x>g+1&&x<W-g-2&&y-Math.abs(ny)>1&&y+Math.abs(ny)<H-2){d=sg*(at(x+nx,y+ny)-at(x-nx,y-ny));c=1}
      S[i]=S[i-1]+clamp(d,-32,32);P[i]=P[i-1]+(d>4.5?1:0);M[i]=M[i-1]+(d<-4.5?1:0);C[i]=C[i-1]+c}return{u,x0,S,P,M,C}};
  const sc=(r,k)=>{const c=r.C[k];if(c<Math.max(9,k*.16))return null;const pos=r.P[k]>=r.M[k],T=pos?r.P:r.M;let th=1;for(let z=0;z<3;z++){const a=Math.floor(k*z/3),b=Math.floor(k*(z+1)/3),n=r.C[b]-r.C[a];if(n>4)th=Math.min(th,(T[b]-T[a])/n)}
    return(Math.abs(r.S[k])/c/26+T[k]/c)*(.45+.55*th)*(pos?1:.93)*(.8+.2*Math.min(1,c/k*1.6))};
  const mk=(x,sg)=>{const R=[];for(const dx of[-.03,-.015,0,.015,.03])for(let u=sg>0?-5.6:-1.6;u<=(sg>0?1.6:5.6);u+=.013*Math.max(1,Math.abs(u)*1.1))R.push(ray(x+dx*w,u,sg));return R};
  const RL=mk(xl,1),RR=mk(xr,-1),kOf=(s,ra)=>Math.round(w*(1/ra-1)/s/st);
  // 縁の候補を絞る（長さは、ふつうの立ち位置を仮定）
  const pre=(R,o)=>{const A=[];for(const r of R){let b=0;for(const s of[1,1.5,2.4,4]){const k=kOf(s,RC);if(k<N&&k>14)b=Math.max(b,sc(r,k)||0)}if(b)A.push([b,r])}A.sort((a,b)=>b[0]-a[0]);const Z=[];for(const a of A){if(Z.length>=26)break;if(Z.filter(z=>Math.abs(z[1].u-a[1].u)<.02*(1+Math.abs(a[1].u))).length<1)Z.push(a)}return Z.map(z=>z[1])};
  const A=pre(RL),B=pre(RR),Q=[];
  for(const l of A)for(const r of B){const s=r.u-l.u,wd=r.x0-l.x0;if(s<.5||s>6)continue;
    for(const ra of RC<.3?[.215,.235,.255,.275,.3,.33]:[.28,.305,.33,.36,.4]){const k=Math.round(wd*(1/ra-1)/s/st);if(k>=N-2||k<14)continue;const a=sc(l,k),b=sc(r,k);if(a==null||b==null)continue;
      Q.push({l,r,s,wd,v:K1[0]*(a+b)-K1[3]*Math.abs(l.x0-xl+(r.x0-xr))/w*4-.1*(((ra-RC)/.035)**2)-K1[5]*Math.log(s)})}}
  if(!Q.length)return null;Q.sort((a,b)=>b.v-a.v);
  // ファウルライン：縁の線が終わり、溝の帯が床に変わる高さ
  let best=null;const seen=new Set();
  for(const q of Q){const id=q.l.u.toFixed(2)+q.r.u.toFixed(2);if(seen.has(id))continue;seen.add(id);if(seen.size>24)break;const{l,r,s,wd}=q;
    const step=(R,sg,k)=>{const y=yf+k*st+1;if(y>H-7)return null;let sum=0,ab=0,n=0;for(let i=0;i<10;i++){const x=R.x0+R.u*(k*st+1)+sg*s*(k*st+wd/s)*(.02+.03*i);if(x<1||x>W-2)continue;const d=(at(x,y+2.2)+at(x,y+4))-(at(x,y-2.2)+at(x,y-4));sum+=d/2;ab+=Math.abs(d)/2;n++}return n<4?null:.6*Math.abs(sum/n)+.4*ab/n};
    const drop=(R,k)=>{const m=Math.max(6,Math.round(k*.16));if(k+m>N)return null;const pos=R.P[k]>=R.M[k],T=pos?R.P:R.M,c0=R.C[k]-R.C[k-m],c1=R.C[k+m]-R.C[k];if(c0<m*.6||c1<m*.6)return null;return(T[k]-T[k-m])/c0-(T[k+m]-T[k])/c1};
    // 本当のファウルラインより先には、縁の線は続かない。続いていれば、床の映り込みなどの横線と見る
    const past=(R,k)=>{const e=Math.min(N,k+Math.max(8,Math.round(k*.3))),T=R.P[k]>=R.M[k]?R.P:R.M,c=R.C[e]-R.C[k];return c<5?0:(T[e]-T[k])/c};
    const k0=Math.max(14,Math.round(wd*(1/(RC<.3?.345:.43)-1)/s/st)),k1=Math.min(N-4,Math.round(wd*(1/(RC<.3?.19:.27)-1)/s/st));
    let pb=null;for(let k=k0;k<=k1;k++){const a=sc(l,k),b=sc(r,k);if(a==null||b==null)continue;const ra=wd/(wd+s*k*st);
      const h=[step(l,-1,k),step(r,1,k)].filter(v=>v!=null),dr=[drop(l,k),drop(r,k)].filter(v=>v!=null);const cz=Math.max(past(l,k),past(r,k));
      const v=K1[0]*(a+b)+K1[1]*(h.length?Math.min(ST,Math.max(...h)/26):0)+K1[2]*(dr.length?dr.reduce((a,b)=>a+b)/dr.length:0)-4*cz-K1[4]*.3*(((ra-RC)/.035)**2)-K1[3]*2*Math.abs((l.x0-xl)+(r.x0-xr))/w-K1[5]*Math.log(s);
      if(!pb||v>pb.q)pb={q:v,l,r,k,s,wd,ra}}
    if(pb&&(!best||pb.q>best.q))best=pb
  }
  if(!best)return null; const y=yf+best.k*st+1;
  return{q:best.q,ra:best.ra,bl:[best.l.x0,yf],br:[best.r.x0,yf],fl:[best.l.x0+best.l.u*(y-yf),y],fr:[best.r.x0+best.r.u*(y-yf),y]};
}
/* 2枚の絵のずれ。線を決めたあとにカメラが少し動いた分を求める。[横, 縦, 合わなさ]（人で隠れた所は、合わないものとして外す） */
function drift(a,b,w,h){
  const S=16,n=w*h,g=q=>{const o=new Uint8Array(n);for(let i=0,j=0;i<n;i++,j+=4)o[i]=(q[j]*77+q[j+1]*150+q[j+2]*29)>>8;return o},A=g(a),B=g(b),L=[];
  for(let y=4;y+S<h-4;y+=S)for(let x=4;x+S<w-4;x+=S){let u=0,v=0;for(let j=0;j<S;j+=2)for(let i=0;i<S;i+=2){const p=(y+j)*w+x+i;u+=Math.abs(A[p+1]-A[p-1]);v+=Math.abs(A[p+w]-A[p-w])}if(u+v>420)L.push([Math.min(u,v)+.2*(u+v),x,y])}
  L.sort((p,q)=>q[0]-p[0]);const K=L.slice(0,150);if(K.length<14)return[0,0,99];
  const cost=(dx,dy,t)=>{const C=[];for(const[,x,y]of K){if(x+dx<0||y+dy<0||x+dx+S>w||y+dy+S>h)continue;let s=0,e=0,c=0;for(let j=0;j<S;j+=t)for(let i=0;i<S;i+=t){const d=A[(y+j)*w+x+i]-B[(y+dy+j)*w+x+dx+i];s+=Math.abs(d);e+=d;c++}C.push(Math.max(0,s-.7*Math.abs(e))/c)}if(C.length<K.length*.45)return 99;C.sort((p,q)=>p-q);const m=Math.ceil(C.length*.6);let z=0;for(let i=0;i<m;i++)z+=C[i];return z/m};
  const M=Math.round(Math.max(w,h)*.13);let z=[99,0,0];for(let dy=-M;dy<=M;dy+=2)for(let dx=-M;dx<=M;dx+=2){const c=cost(dx,dy,4)+.006*Math.hypot(dx,dy);if(c<z[0])z=[c,dx,dy]}
  const[,X,Y]=z;z=[99,X,Y];for(let dy=Y-2;dy<=Y+2;dy++)for(let dx=X-2;dx<=X+2;dx++){const c=cost(dx,dy,2);if(c<z[0])z=[c,dx,dy]}
  const sub=(p,o,q)=>{const d=p+q-2*o;return d>0&&p<99&&q<99?clamp((p-q)/(2*d),-.5,.5):0},c0=cost(z[1],z[2],2);
  return[z[1]+sub(cost(z[1]-1,z[2],2),c0,cost(z[1]+1,z[2],2)),z[2]+sub(cost(z[1],z[2]-1,2),c0,cost(z[1],z[2]+1,2)),z[0]];
}
/* ほどいたコマ（YUV）を、分析に使う大きさの絵にする */
let YX=null;
function fromYuv(m,w,h){
  const S=new Uint8Array(m.buf),need=S.length+w*h*4+64;if(!YX){YX=new WebAssembly.Instance(FAST,{}).exports}const M=YX.memory,b=YX.base()+63&~63;if(b+need>M.buffer.byteLength)M.grow(Math.ceil((b+need-M.buffer.byteLength)/65536));
  const U=new Uint8Array(M.buffer),o=b+S.length+63&~63,[y,u,v]=m.L;U.set(S,b);YX.yuv(b+y.offset,y.stride,b+u.offset,b+(v?v.offset:u.offset+1),u.stride,v?1:2,m.fw,m.fh,m.rot,m.full?1:0,w,h,o);return new Uint8ClampedArray(M.buffer,o,w*h*4)}
/* 画面側とのやりとり */
if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope){
  let A=null,OLD=null;const bye=()=>{if(A&&!A.lag)OLD=A.leave()||OLD;A=null};postMessage({type:'can',yuv:!!FAST});
  self.onmessage=({data:m})=>{
    try{
      if(m.type==='lane')postMessage({type:'lane',id:m.id,guide:detectLane(new Uint8ClampedArray(m.buf),m.w,m.h,m.seed)});
      else if(m.type==='init'){bye();A=new Analyzer({w:m.w,h:m.h,guide:m.guide,lag:m.lag,mem:m.mem,old:m.lag?null:OLD})}
      else if(m.type==='arrows')postMessage({type:'arrows',id:m.id,...arrowFix(m.L.map(b=>new Uint8Array(b)),m.w,m.h,m.guide)});
      else if(m.type==='drift')postMessage({type:'drift',id:m.id,d:drift(new Uint8ClampedArray(m.a),new Uint8ClampedArray(m.b),m.w,m.h)})
      else if(m.type==='frame'){const ev=A?A.frame(m.L?fromYuv(m,A.w,A.h):new Uint8ClampedArray(m.buf),m.t):[];for(const e of ev)delete e.track;postMessage({type:'did',job:m.job,ev,t:m.t,s:A?A.shift:null})}
      else if(m.type==='end'){const ev=A?A.flush():[];bye();for(const e of ev)delete e.track;postMessage({type:'ended',id:m.id,ev})}
      else if(m.type==='stop')bye();
    }catch(e){A=null;postMessage({type:'error',id:m.id,job:m.job,message:String(e&&e.stack||e)})}
  };
}
if(typeof module!=='undefined')module.exports={arrowFix,findArrows,drift,Analyzer,detectLane,homography,median,clamp};
