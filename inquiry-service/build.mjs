import {readFileSync,writeFileSync} from 'node:fs';
const read=name=>readFileSync(new URL(name,import.meta.url),'utf8');
const assets={
  '/admin':['text/html',read('admin.html')],
  '/admin.js':['text/javascript',read('admin.js')],
  '/admin.css':['text/css',read('admin.css')],
  '/excel.mjs':['text/javascript',read('excel.mjs')],
  '/setup.txt':['text/plain',read('GoogleMail.gs')]
};
writeFileSync(new URL('assets.generated.mjs',import.meta.url),'export default '+JSON.stringify(assets)+';\n');
