"""On-demand local admin UI. Only the logged-in operator's Wrangler accesses D1."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from http.cookies import SimpleCookie
from pathlib import Path
import json
import os
import re
import secrets
import shutil
import subprocess
import sys
import threading
import time
import webbrowser

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
CLI = ROOT / 'work/cf/node_modules/wrangler/bin/wrangler.js'
NODE = os.environ.get('INBOX_NODE') or shutil.which('node')
FILES = {'/admin': ('admin.html','text/html'), '/admin.js': ('admin.js','text/javascript'),
         '/admin.css': ('admin.css','text/css'), '/excel.mjs': ('excel.mjs','text/javascript'),
         '/setup.txt': ('GoogleMail.gs','text/plain')}
STATES = ('new','contacted','closed','spam')
NOTICES = ('pending','sending','accepted','failed')
LOCK = threading.Lock()
START = secrets.token_urlsafe(32)
SESSION = secrets.token_urlsafe(32)


def query(sql):
    env = dict(os.environ, WRANGLER_HIDE_BANNER='true', WRANGLER_SEND_METRICS='false')
    result = subprocess.run([NODE, str(CLI), 'd1','execute','cncshaft-inquiries','--remote',
                             '--config','inquiry-service/wrangler.toml','--json','--command',sql],
                            cwd=ROOT, env=env, capture_output=True, timeout=26,
                            creationflags=getattr(subprocess, 'CREATE_NO_WINDOW',0))
    if result.returncode:
        raise RuntimeError('Cloudflare connection failed')
    commands = json.loads(result.stdout.decode('utf-8-sig'))
    if not commands or not all(cmd['success'] for cmd in commands):
        raise RuntimeError('D1 query failed')
    return commands


def run(action, data):
    if action=='list':
        clauses=['1=1']
        for field,col,choices in [('status','status',STATES),('mail','notification',NOTICES)]:
            value=data.get(field)
            if value:
                if value not in choices:
                    return 400, {}
                clauses.append(f"{col}='{value}'")
        before=data.get('before') or 9007199254740991
        q=data.get('q','')
        if type(before) is not int or not 1<=before<=9007199254740991 or not isinstance(q,str) or len(q)>300:
            return 400, {}
        if q.strip():
            fields=" || ' ' || ".join('reference first_name last_name company email phone country message page'.split())
            # D1 CLI has no bind parameters. Encode user text as an unambiguous SQLite blob literal.
            needle=q.strip().encode('utf8').hex()
            clauses.append(f"instr(lower({fields}),lower(CAST(X'{needle}' AS TEXT)))>0")
        where=' FROM inquiries WHERE '+' AND '.join(clauses)
        count, rows, cfg=query('SELECT count(*) AS n'+where+'; SELECT *'+where+
                               f' AND id<{before} ORDER BY id DESC LIMIT 31; '+
                               'SELECT mail_digest IS NOT NULL AS active,last_sync FROM owner_config WHERE id=1')
        items=rows['results']
        config=cfg['results'][0]
        return 200,dict(total=count['results'][0]['n'], rows=items[:30],
                        next=items[29]['id'] if len(items)>30 else None,
                        provider='gmail' if config['active'] else 'formsubmit',lastSync=config['last_sync'])
    if action=='status':
        ref, state, prev = (data.get(k,'') for k in ('reference','status','previous'))
        if not re.fullmatch('TY-[A-Z0-9]{6,14}-[A-Z0-9]{4,36}',ref) or state not in STATES or prev not in STATES:
            return 400, {}
        update=query(f"UPDATE inquiries SET status='{state}' WHERE reference='{ref}' AND status='{prev}'")
        return (200,{'ok':True}) if update[0]['meta']['changes'] else (409,{})
    if action=='link':
        fingerprint=data.get('fingerprint','')
        if not re.fullmatch('[0-9a-f]{64}',fingerprint):
            return 400, {}
        query(f"UPDATE owner_config SET pending_digest='{fingerprint}' WHERE id=1")
        return 200, {'ok':True}
    return 404, {}


class Inbox(BaseHTTPRequestHandler):
    def log_message(self,*args):
        pass

    def reply(self,status,body=b'',mime='application/json',headers=None):
        self.send_response(status)
        self.send_header('Content-Type',mime+'; charset=utf-8')
        self.send_header('Content-Length',str(len(body)))
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Frame-Options','DENY')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('Content-Security-Policy',"default-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'")
        for key,value in (headers or {}).items():
            self.send_header(key,value)
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        global START
        if self.headers.get('Host')!=self.server.domain:
            return self.reply(403)
        with LOCK:
            if START and self.path=='/open/'+START:
                START=None
                return self.reply(303,headers={'Location':'/admin','Set-Cookie':
                    'localInbox='+SESSION+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800'})
        if self.path not in FILES:
            return self.reply(404)
        name,mime=FILES[self.path]
        body=(HERE/name).read_bytes()
        if name=='admin.html':
            body=body.replace(b'<form id="login">','<form id="login"><p>本机入口已关闭或连接失败，请重新双击 OpenInbox.cmd。</p><fieldset hidden disabled>'.encode()).replace(b'<p id="loginError"',b'</fieldset><p id="loginError"')
        return self.reply(200,body,mime)

    def do_POST(self):
        global SESSION
        if self.headers.get('Host')!=self.server.domain or self.headers.get('Origin')!='http://'+self.server.domain:
            return self.reply(403)
        cookie=SimpleCookie(self.headers.get('Cookie','')).get('localInbox')
        if not cookie or not SESSION or not secrets.compare_digest(cookie.value,SESSION):
            return self.reply(401)
        if self.headers.get_content_type()!='application/json' or not self.path.startswith('/admin/api/'):
            return self.reply(400)
        action=self.path.split('/')[-1]
        if action=='logout':
            SESSION=None
            return self.reply(200,b'{"ok":true}',headers={'Set-Cookie':'localInbox=; Max-Age=0; Path=/'})
        try:
            size=int(self.headers.get('Content-Length','0'))
            if not 0<size<=4096:
                return self.reply(400)
            data=json.loads(self.rfile.read(size))
            if not isinstance(data,dict):
                return self.reply(400)
            status,output=run(action,data)
        except Exception:
            return self.reply(503)
        self.reply(status,json.dumps(output,ensure_ascii=False).encode())


def main():
    if not NODE or not CLI.exists():
        raise SystemExit('Wrangler installation not found')
    if '--check' in sys.argv:
        status,data=run('list',{'q':'TY-D1CHECK1-73952'})
        print(status,'QA matches',data['total'],'provider',data['provider'])
        return
    with ThreadingHTTPServer(('127.0.0.1',0),Inbox) as server:
        server.domain='127.0.0.1:'+str(server.server_port)
        server.timeout=1
        start=time.monotonic()
        print('CNCshaft inbox - close this window to stop the local server.')
        webbrowser.open('http://'+server.domain+'/open/'+START)
        while SESSION and time.monotonic()-start<(120 if START else 28800):
            server.handle_request()


if __name__=='__main__':
    main()
