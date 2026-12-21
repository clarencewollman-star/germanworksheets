"""Isolated integration tests; never touches the deployed inbox."""
import base64
from datetime import datetime, timedelta, timezone
import io
import json
import os
from pathlib import Path
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
import urllib.error
from PIL import Image

with tempfile.TemporaryDirectory() as directory:
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        port = sock.getsockname()[1]
    env = dict(os.environ, FEEDBACK_DATA=directory, FEEDBACK_PORT=str(port), FEEDBACK_ADMIN_PASSWORD='test-only-password', FEEDBACK_COOKIE_SECURE='false')
    base = f'http://127.0.0.1:{port}/api/feedback/'
    cookie = ''

    def call(path, data=None, headers=None, authorized=True):
        request_headers = {'Content-Type':'application/json', 'X-Feedback-Request':'1'}
        if authorized:
            request_headers['Cookie'] = cookie
        request_headers.update(headers or {})
        request = urllib.request.Request(base + path, data=None if data is None else json.dumps(data).encode(), headers=request_headers)
        try:
            response = urllib.request.urlopen(request)
        except urllib.error.HTTPError as error:
            response = error
        raw = response.read()
        value = json.loads(raw) if response.headers.get_content_type() == 'application/json' else raw
        return response.status, value, response.headers

    def start():
        process = subprocess.Popen([sys.executable, str(Path(__file__).with_name('server.py'))], env=env)
        for _ in range(100):
            try:
                call('messages')
                return process
            except OSError:
                time.sleep(.05)
        process.terminate(); process.wait()
        raise RuntimeError('Server failed to start')

    process = start()
    try:
        assert call('messages')[0] == 401
        assert call('analytics?days=7', authorized=False)[0] == 401
        home_view = {'page': 'home', 'event': 'view', 'visit': True}
        assert call('analytics/event', {**home_view, 'text':'private'}, authorized=False)[0] == 400
        assert call('analytics/event', {**home_view, 'page':'/admin'}, authorized=False)[0] == 400
        assert call('analytics/event', {**home_view, 'event':'pdf'}, authorized=False)[0] == 400
        assert call('analytics/event', {**home_view, 'visit':1}, authorized=False)[0] == 400
        assert call('analytics/event', home_view, {'Origin':'https://elsewhere.invalid'}, authorized=False)[0] == 403
        assert call('analytics/event', home_view, {'X-Feedback-Request':'0'}, authorized=False)[0] == 403
        assert call('analytics/event', home_view, authorized=False)[0] == 200
        assert call('analytics/event', {'page':'handwriting','event':'view','visit':False}, authorized=False)[0] == 200
        assert call('analytics/event', {'page':'handwriting','event':'pdf','visit':False}, authorized=False)[0] == 200
        for header in ({'DNT':'1'},{'Sec-GPC':'1'},{'User-Agent':'ExampleBot'}):
            assert call('analytics/event', home_view, header, authorized=False)[0] == 200
        assert call('song-queue', authorized=False)[0] == 401
        assert call('song-queue/import', {'files': []}, authorized=False)[0] == 401
        assert call('song-queue/update', {}, authorized=False)[0] == 401
        assert call('daily-verses', authorized=False)[1] == {'verses': []}
        assert call('daily-verses', {'verses': [[43, 3, 16]]}, authorized=False)[0] == 401
        assert call('submit', {'message':'hello'}, {'Origin':'https://elsewhere.invalid'})[0] == 403
        assert call('submit', {'message':'hello'}, {'X-Feedback-Request':'0'})[0] == 403
        assert call('submit', {'message':''})[0] == 400
        assert call('submit', {'message':'hello','screenshot':'invalid'})[0] == 400
        image = io.BytesIO()
        Image.new('RGB',(20,20),'white').save(image,'PNG')
        assert call('submit', {'message':'<script>alert(1)</script>', 'screenshot':base64.b64encode(image.getvalue()).decode(), 'page':'/index.html','version':'1.35.0'})[0] == 201
        assert call('login', {'username':'admin','password':'wrong'})[0] == 401
        status, _, headers = call('login', {'username':'admin','password':'test-only-password'})
        assert status == 200 and 'HttpOnly' in headers['Set-Cookie'] and 'SameSite=Strict' in headers['Set-Cookie']
        cookie = headers['Set-Cookie'].split(';')[0]
        analytics = call('analytics?days=7')[1]
        assert len(analytics['daily']) == 7 and analytics['timezone'] == 'UTC'
        assert analytics['totals'] == {'view':2,'visit':1,'create':0,'pdf':1,'word':0,'powerpoint':0,'song_play':0,'project':0}
        assert {p['page'] for p in analytics['pages']} == {'home','handwriting'}
        assert call('analytics/event', home_view)[0] == 200  # signed-in admin is excluded
        assert call('analytics?days=7')[1] == analytics
        yesterday = (datetime.now(timezone.utc).date() - timedelta(days=1)).isoformat()
        delayed = dict(home_view, day=yesterday, receipt='a'*32)
        for invalid in [dict(delayed, day='2099-12-31'), dict(delayed, day=None),
                        dict(delayed, receipt='private'), dict(delayed, name='student')]:
            assert call('analytics/event', invalid, authorized=False)[0] == 400
        for _ in range(2):
            assert call('analytics/event', delayed, authorized=False)[0] == 200
        analytics = call('analytics?days=7')[1]
        assert analytics['daily'][-2]['view'] == analytics['daily'][-2]['visit'] == 1
        assert analytics['totals']['view'] == 3
        assert call('analytics?days=9999')[0] == 400
        assert call('analytics?days=7&days=30')[0] == 400
        metadata = {'sourceFolder':'C:/Music/Meine Melodien','files':[
            {'filePath':'Meine Melodien/001 Beispiel.mp3','size':1000,'modified':1234},
            {'filePath':'Meine Melodien/Unterordner/002 Lied.mp3','size':2000,'modified':2345}]}
        assert call('song-queue/import', metadata, {'X-Feedback-Request':'0'})[0] == 403
        assert call('song-queue/import', {'files':[{'filePath':'Music/../x.mp3','size':10,'modified':1}]})[0] == 400
        assert call('song-queue/import', metadata)[1]['added'] == 2
        rows = call('song-queue')[1]['songs']
        assert len(rows) == 2 and rows[0]['title'] == 'Beispiel'
        entry = rows[0]
        update = {'id':entry['id'],'revision':entry['revision'],'title':'Beispiel','lyrics':'','state':'ready'}
        assert call('song-queue/update', update)[0] == 400
        lyrics = '1. Dies ist ein Lied.\n\n2. Das ist ein Vers.'
        update['lyrics'] = lyrics
        assert call('song-queue/update', update)[1]['lyrics'] == lyrics
        assert call('song-queue/update', update)[0] == 409
        assert call('song-queue/import', metadata)[1]['added'] == 0
        ready = call('song-queue')[1]['songs'][0]
        assert ready['lyrics'] == lyrics and ready['state'] == 'ready'
        assert ready['sourceFolder'] == metadata['sourceFolder']
        assert call('song-queue', authorized=False)[0] == 401
        assert call('daily-verses', {'verses': [[43, 3, 16]]}, {'X-Feedback-Request': '0'})[0] == 403
        for invalid in ([[1, 1, 1]], [[43, 3, 999]], [[True, 3, 16]], [['43', 3, 16]]):
            assert call('daily-verses', {'verses': invalid})[0] == 400
        saved = [[43, 3, 16], [50, 4, 4]]
        assert call('daily-verses', {'verses': saved + [saved[0]]})[1] == {'verses': saved}
        assert call('daily-verses', authorized=False)[1] == {'verses': saved}
        status, inbox, _ = call('messages')
        assert status == 200 and inbox['unread'] == 1 and len(inbox['messages']) == 1
        identifier = inbox['messages'][0]['id']
        path = f'messages/{identifier}'
        assert call(path+'/screenshot', authorized=False)[0] == 401
        assert call(path+'/screenshot')[1][:2] == b'\xff\xd8'
        assert call('update', {'id':identifier,'status':'In progress','unread':False})[0] == 200
        assert call('messages')[1]['unread'] == 0
        assert call('update', {'id':identifier,'status':'Resolved','unread':True})[0] == 200
        assert call('messages')[1]['unread'] == 1
        process.terminate(); process.wait()
        process = start()
        assert call('messages')[0] == 401
        assert call('analytics?days=7')[0] == 401
        assert call('daily-verses', authorized=False)[1] == {'verses': saved}
        _, _, headers = call('login', {'username':'admin','password':'test-only-password'})
        cookie = headers['Set-Cookie'].split(';')[0]
        assert call('analytics?days=7')[1]['totals'] == analytics['totals']
        assert call('song-queue')[1]['songs'][0]['lyrics'] == lyrics
        assert call('song-queue')[1]['songs'][0]['state'] == 'ready'
        assert call(path)[1]['status'] == 'Resolved'
        assert call('delete', {'id':identifier})[0] == 200
        assert call(path+'/screenshot')[0] == 404
        assert call('logout', {})[0] == 200
        assert call('messages')[0] == 401
        assert call('analytics?days=7')[0] == 401
        assert call('song-queue')[0] == 401
        assert call('daily-verses', {'verses': []})[0] == 401
        for _ in range(12):
            status, _, _ = call('submit', {'message':'test'})
        assert status == 429
        print('PASS: submission, screenshot, authentication, CSRF, inbox actions, anonymous analytics, privacy opt-outs, persistence, session revocation, rate limits')
    finally:
        process.terminate(); process.wait()
