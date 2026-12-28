import assets from './assets.generated.mjs';
import worker from './worker.mjs';
import {manage} from './management.mjs';

export default {
  scheduled: worker.scheduled,
  fetch(req,env) {
    const url=new URL(req.url);
    if (url.pathname==='/inquiries') return worker.fetch(req,env);
    if (url.pathname==='/admin/') return Response.redirect(url.origin+'/admin',302);
    return manage(req,env,assets);
  }
};
