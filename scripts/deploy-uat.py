#!/usr/bin/env python3
"""Deploy the reviewed LandPower commit to the existing Radiant Terra UAT.

Run on appserver1: sudo python3 deploy-uat.py
Creates no database/configuration backup. Adds reviewed Palm Springs content and missing plots only.
Existing release files are retained for application-only recovery.
"""
import datetime
import fcntl
import grp
import hashlib
import html
import json
import os
from pathlib import Path
import pwd
import shutil
import signal
import shlex
import subprocess
import sys
import time
import urllib.parse
import urllib.request
import re
import uuid

COMMIT = ""
BASELINE = "82b860eeb7e88d85ef8a8456e50bc70cc060671c"
MIGRATION_HASHES = {'schema.sql': '6f0995e9dd7db8db258b859aadabf486e63a1b7218214e3ffb735213cc6ce361', 'phase2.sql': '62e3fe6f7cbb7dcc0ff1fd13324b391a8018d32703bacd02ac397d69deb5264f', 'customer-verification.sql': 'df07d959a64f52286044fafb8476f3c2b1698217613f2a6213e3e0d881c96be8', 'site-visits.sql': '61d928be23f43a8d81cc496d7b7de814b95f19eb2795b9b7502f71f1d1f2d3cc', 'simplified-signup.sql': 'fc2857660670173f274ba325d703d782aed11a3d0a6b02dba41b4b2a84eae66c', 'account-access.sql': 'cad4681eb16695a7f0381b0cd435baee2cdbb390cca74cfd2bbf03a273a2c5c3', 'admin-users.sql': 'c4a53d72f65be7c244906f57a3f1e9cd75faebac8d95751c799874342955c427', 'gallery-capacity.sql': '31ef3ba4b0202025f2d8746b3799bd62b11ea012b08f3105b04cf29cd47cd36e', 'public-translations.sql': '09166ed7268fc7ef03711c9edb7b7c3687dc717541589a7b92a1799ba99a3452', 'request-workspace.sql': '5dd162c85af57fab95131a99bf5d73d2051f437ad0dd7aacbba0c4bf58e4b81c', 'sales-workspace.sql': 'da90debdbb0d61f48bae62af29c780df2dd25167cb6c6c2988cb3534430c36f1', 'request-integrations.sql': 'eed171d8a8825d76f79f79a293578536abc4ab39ee8a9feef167e7f9f0d9366c', 'venture-content.sql': '81d3b565be93eb431c754f7e2ae72b7a51de18244c6d764e14f1c95bf1737250', 'account-contacts.sql': '32038feba4f0edfbb07099d89310daeb4a420d9a7929ae5480dd2596927ac03c', 'bot-protection.sql': 'd898682228579283acb3579abaa386d193e419f9346132f1040540e57cc82855', 'whatsapp.sql': 'dbcb0ec6b765851b24ff7f630ca0fcfd409810f24b9a4ecfab43e5e1b0d1840d', 'whatsapp-routing.sql': '23d41ab9725139e7365b18b7823a769f3fc9a0c719d0dd68cc5d20b004577f5a'}
MIGRATION_PROGRAM = '\nimport {Pool} from \'pg\';\nimport {readFileSync} from \'node:fs\';\nimport {createHash} from \'node:crypto\';\nimport {grantRuntime} from \'./server/permissions.ts\';\nconst expected=JSON.parse(process.env.RADIANT_MIGRATION_HASHES);\nconst files=Object.keys(expected);\nconst pool=new Pool({connectionString:process.env.MIGRATION_DATABASE_URL,connectionTimeoutMillis:10000,max:1});\nlet db;\nconst ident=s=>\'"\'+s.replaceAll(\'"\',\'""\')+\'"\';\ntry {\n  db=await pool.connect();\n  if((await db.query(\'SELECT current_database() AS name\')).rows[0].name!==\'radiant_terra\')throw Error(\'Unexpected database\');\n  await db.query(\'BEGIN\');\n  await db.query("SET LOCAL lock_timeout=\'10s\'");\n  await db.query("SET LOCAL statement_timeout=\'120s\'");\n  await db.query(\'SELECT pg_advisory_xact_lock(735104315)\');\n  const prior=(await db.query(\'SELECT version,checksum FROM rt_schema ORDER BY version\')).rows;\n  if(!prior.some(r=>r.version===1)||!prior.some(r=>r.version===2)||prior.some(r=>!Number.isInteger(r.version)||r.version<1||r.version>files.length))throw Error(\'Unexpected migration history\');\n  const tables=(await db.query("SELECT table_name,array_agg(column_name::text ORDER BY ordinal_position) AS columns FROM information_schema.columns WHERE table_schema=\'public\' AND table_name ~ \'^rt_\' AND table_name<>\'rt_schema\' GROUP BY table_name ORDER BY table_name")).rows;\n  for(const t of tables)await db.query(\'LOCK TABLE public.\'+ident(t.table_name)+\' IN SHARE ROW EXCLUSIVE MODE\');\n  async function fingerprint(t){\n    const sql=\'SELECT count(*)::text AS count,md5(coalesce(string_agg(md5(row_to_json(r)::text),\\\'\\\' ORDER BY md5(row_to_json(r)::text)),\\\'\\\')) AS digest FROM (SELECT \'+t.columns.map(ident).join(\',\')+\' FROM public.\'+ident(t.table_name)+\') r\';\n    return JSON.stringify((await db.query(sql)).rows[0]);\n  }\n  const before=new Map();for(const t of tables)before.set(t.table_name,await fingerprint(t));\n  const applied=[];\n  for(const [i,file] of files.entries()){\n    const sql=readFileSync(\'server/\'+file,\'utf8\').replaceAll(\'\\r\\n\',\'\\n\'),checksum=createHash(\'sha256\').update(sql).digest(\'hex\');\n    if(checksum!==expected[file])throw Error(\'Unreviewed migration source\');\n    const saved=prior.find(r=>r.version===i+1);\n    if(saved&&saved.checksum!==checksum)throw Error(\'Existing migration checksum differs\');\n    if(!saved){await db.query(sql);await db.query(\'INSERT INTO rt_schema(version,checksum) VALUES($1,$2)\',[i+1,checksum]);applied.push(i+1);}\n  }\n  await grantRuntime(db);\n  await db.query(\'REVOKE ALL ON rt_schema FROM radiant_app\');\n  for(const t of tables)if(await fingerprint(t)!==before.get(t.table_name))throw Error(\'Existing UAT records changed\');\n  await db.query(\'COMMIT\');\n  console.log(JSON.stringify({ok:true,versions:files.length,applied,preservedTables:tables.length}));\n}catch(e){\n  if(db)await db.query(\'ROLLBACK\').catch(()=>{});\n  const safe=[\'Unexpected database\',\'Unexpected migration history\',\'Unreviewed migration source\',\'Existing migration checksum differs\',\'Existing UAT records changed\'];\n  console.log(JSON.stringify({ok:false,error:safe.includes(e.message)?e.message:\'Migration transaction failed; code \'+(e.code||\'unavailable\')}));\n  process.exitCode=1;\n}finally{db?.release();await pool.end();}\n'
REPOSITORY = "https://github.com/jitendrabanna/LandPower.git"
SERVICE = "radiant-terra-uat.service"
ACCOUNT = "radiant-uat"
BASE = Path("/opt/radiant-terra-uat")
RUNTIME = Path("/etc/radiant-terra-uat/runtime.env")
CONTAINER = "radiant-terra-uat-database-1"
PUBLIC = "https://appserver1.tail40c713.ts.net:10000"
LOCAL = "http://127.0.0.1:5283"
TITLE = "Land Power | Real Estate & Constructions in Visakhapatnam"


class DeploymentError(Exception):
    pass


def database_url(value):
    parsed = urllib.parse.urlsplit(value)
    if (parsed.scheme not in ("postgres", "postgresql")
            or parsed.hostname not in ("127.0.0.1", "localhost")
            or parsed.port != 5483 or parsed.path != "/radiant_terra"
            or parsed.fragment):
        raise DeploymentError("Database URL is not the expected local UAT database on port 5483.")
    return parsed


def migration_url(runtime, container):
    """Use existing credentials; never create or rotate a database password."""
    app = database_url(runtime["DATABASE_URL"])
    if urllib.parse.unquote(app.username or "") != "radiant_app":
        raise DeploymentError("The runtime database account is not radiant_app.")
    existing = runtime.get("MIGRATION_DATABASE_URL")
    if existing:
        database_url(existing)
        return existing
    values = dict(item.split("=", 1) for item in container["Config"]["Env"] if "=" in item)
    owner = values.get("POSTGRES_USER", "postgres")
    if values.get("POSTGRES_DB", owner) != "radiant_terra":
        raise DeploymentError("The Docker database name differs from the application's database.")
    password = values.get("POSTGRES_PASSWORD")
    if not password:
        raise DeploymentError("No existing migration credential was available. No service changes made. Provide the path of the UAT migration environment file, not its contents.")
    credentials = urllib.parse.quote(owner, safe="") + ":" + urllib.parse.quote(password, safe="")
    return urllib.parse.urlunsplit((app.scheme, credentials + "@127.0.0.1:5483", app.path, app.query, ""))



def gallery_signature(gallery):
    """Compare public content across old and new DTOs; SQL checks retain every old column.
    The new public DTO deliberately omits internal position/state/revision fields.
    List order, visible content, selected hero/cover and all image URLs must match.
    """
    fields = ('id', 'ventureId', 'title', 'caption', 'alt', 'category', 'cover',
              'hero', 'width', 'height', 'url', 'thumbnail', 'original')
    media = []
    for item in gallery['media']:
        row = {key: item[key] for key in fields}
        if item.get('translations') is not None:
            row['translations'] = item['translations']
        media.append(row)
    return {'ventureId': gallery['ventureId'], 'revision': gallery['revision'], 'media': media}


class Deployer:
    def __init__(self, base=BASE):
        self.base = Path(base)
        self.current = self.base / "current"
        self.releases = self.base / "releases"
        self.node = self.base / "node/bin/node"
        self.npm = self.base / "node/bin/npm"
        self.token = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ") + "-" + uuid.uuid4().hex[:6]
        self.release = self.releases / (COMMIT[:12] + "-" + self.token)
        self.old_link = None
        self.old_directory = None
        self.switched = False
        self.migrated = False
        self.log_file = None
        self.secrets = []
        self.env = dict(os.environ)
        for key in ("NODE_OPTIONS", "NODE_PATH", "DATABASE_URL", "MIGRATION_DATABASE_URL", "IDENTITY_ENCRYPTION_KEY", "IDENTITY_LOOKUP_KEY"):
            self.env.pop(key, None)
        self.env["PATH"] = str(self.node.parent) + ":/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
        self.env["SYSTEMD_PAGER"] = "cat"
        self.env["SYSTEMD_COLORS"] = "0"

    def clean(self, value):
        for secret in sorted(set(self.secrets), key=len, reverse=True):
            if secret:
                value = value.replace(secret, "[REDACTED]")
        return value

    def say(self, message):
        message = self.clean(str(message))
        print(message, flush=True)
        if self.log_file:
            self.log_file.write(message + "\n")
            self.log_file.flush()

    def run(self, command, *, cwd=None, env=None, app_user=False, private=False, timeout=900):
        if app_user:
            command = ["runuser", "-u", ACCOUNT, "--"] + list(map(str, command))
        result = subprocess.run(list(map(str, command)), cwd=cwd, env=env or self.env,
                                text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=timeout,
                                preexec_fn=(lambda: os.umask(0o022)) if app_user else None)
        if not private and self.log_file:
            self.log_file.write(self.clean(result.stdout))
            self.log_file.flush()
        if result.returncode:
            if not private:
                self.say(result.stdout[-5000:])
            name = " ".join(map(str, command[:3]))
            raise DeploymentError(name + " failed (exit " + str(result.returncode) + ").")
        return result.stdout.strip()

    def property(self, name):
        return self.run(["systemctl", "show", SERVICE, "--no-pager", "--value", "--property=" + name], private=True)

    def state(self, status):
        # Deployment metadata only. No database contents or credentials are saved.
        record = {"status": status, "commit": COMMIT, "release": str(self.release),
                  "previous_link": self.old_link,
                  "previous_directory": str(self.old_directory) if self.old_directory else None,
                  "migration_completed": self.migrated,
                  "log": self.log_file.name if self.log_file else None}
        target = self.base / "deployment-state.json"
        temporary = self.base / (".deployment-state-" + self.token)
        temporary.write_text(json.dumps(record, indent=2) + "\n")
        os.chmod(temporary, 0o600)
        os.replace(temporary, target)

    def get(self, url):
        request = urllib.request.Request(url, headers={"Cache-Control": "no-cache", "Accept-Encoding": "identity", "User-Agent": "Radiant-Terra-UAT-Deployment"})
        with urllib.request.urlopen(request, timeout=12) as response:
            if response.status != 200:
                raise DeploymentError("HTTP verification did not return 200.")
            return response.read(20 * 1024 * 1024)

    def preflight(self):
        self.say("1/6 Checking the existing Radiant Terra service and database. No UAT backup will be created.")
        for executable in ("git", "runuser", "docker", "systemctl"):
            if not shutil.which(executable, path=self.env["PATH"]):
                raise DeploymentError("Required command is missing: " + executable)
        if not self.node.is_file() or not self.npm.is_file():
            raise DeploymentError("The existing application Node/npm installation was not found.")
        version = self.run([self.node, "-p", "process.versions.node"], private=True)
        if tuple(map(int, version.split(".")[:2])) < (24, 12):
            raise DeploymentError("The service's Node installation must be version 24.12 or later.")
        if self.property("WorkingDirectory") != str(self.current):
            raise DeploymentError("Service WorkingDirectory changed. No deployment attempted.")
        if self.property("User") != ACCOUNT or self.property("Group") not in (ACCOUNT, ""):
            raise DeploymentError("Unexpected application service account.")
        command = self.property("ExecStart")
        if str(self.node) not in command or "server/index.ts" not in command:
            raise DeploymentError("Unexpected service startup command.")
        if self.property("EnvironmentFiles") != str(RUNTIME) + " (ignore_errors=no)":
            raise DeploymentError("Unexpected service environment-file configuration.")
        for hook in ("ExecStartPre", "ExecStartPost", "ExecStop", "ExecStopPost"):
            if self.property(hook):
                raise DeploymentError("Service has a " + hook + " hook that must be reviewed before this no-backup deployment. No service changes made.")
        if self.property("ActiveState") != "active":
            raise DeploymentError("The existing application is not active. Diagnose its current status first.")
        if not self.current.is_dir():
            raise DeploymentError("The current application directory is missing.")
        resolved = self.current.resolve()
        if not resolved.is_relative_to(self.base.resolve()) or resolved == self.base.resolve():
            raise DeploymentError("The current release resolves outside the expected application tree.")
        if self.releases.is_symlink():
            raise DeploymentError("The releases directory must not be a symlink.")
        if self.current.is_symlink():
            self.old_link = os.readlink(self.current)
        self.runtime_digest = hashlib.sha256(RUNTIME.read_bytes()).hexdigest()
        keys = ["DATABASE_URL", "MIGRATION_DATABASE_URL", "APP_ORIGIN", "PORT", "NODE_ENV"]
        # Match systemd precedence: EnvironmentFile values override Environment.
        # Read only the required keys; never echo the service's environment.
        inline = dict(item.split("=", 1) for item in shlex.split(self.property("Environment")) if "=" in item)
        runtime = {key: inline.get(key, "") for key in keys}
        javascript = "console.log(JSON.stringify(Object.fromEntries(" + json.dumps(keys) + ".filter(k=>process.env[k]!==undefined).map(k=>[k,process.env[k]]))))"
        file_values = json.loads(self.run([self.node, "--env-file=" + str(RUNTIME), "-e", javascript], env={"PATH": self.env["PATH"]}, private=True))
        runtime.update(file_values)
        for name in ("DATABASE_URL", "MIGRATION_DATABASE_URL"):
            if runtime.get(name):
                self.secrets.extend([runtime[name], urllib.parse.unquote(urllib.parse.urlsplit(runtime[name]).password or "")])
        if runtime["APP_ORIGIN"] != PUBLIC or runtime["NODE_ENV"] != "production" or runtime["PORT"] not in ("", "5283"):
            raise DeploymentError("Runtime origin, environment or port differs from the confirmed UAT configuration.")
        container = json.loads(self.run(["docker", "inspect", CONTAINER], private=True))[0]
        labels = container["Config"].get("Labels") or {}
        ports = container["NetworkSettings"]["Ports"].get("5432/tcp") or []
        if (not container["State"]["Running"] or labels.get("com.docker.compose.project") != "radiant-terra-uat"
                or not any(p["HostIp"] == "127.0.0.1" and p["HostPort"] == "5483" for p in ports)):
            raise DeploymentError("The database container does not match the known UAT database.")
        values = dict(item.split("=", 1) for item in container["Config"]["Env"] if "=" in item)
        if not values.get("POSTGRES_PASSWORD") and values.get("POSTGRES_PASSWORD_FILE"):
            secret = self.run(["docker", "exec", CONTAINER, "cat", "--", values["POSTGRES_PASSWORD_FILE"]], private=True)
            container["Config"]["Env"].append("POSTGRES_PASSWORD=" + secret)
        admin = migration_url(runtime, container)
        self.secrets.extend([admin, urllib.parse.unquote(urllib.parse.urlsplit(admin).password or "")])
        self.migration_env = {**self.env, "DATABASE_URL": runtime["DATABASE_URL"], "MIGRATION_DATABASE_URL": admin}
        manifest = json.loads(self.get(LOCAL + "/release.json"))
        if manifest.get("commit") not in (BASELINE, COMMIT):
            raise DeploymentError("UAT has a different release. Review the live commit before deployment.")
        self.gallery_before = json.loads(self.get(LOCAL + "/api/gallery/grove"))
        if self.gallery_before.get("ventureId") != "grove" or not self.gallery_before.get("media"):
            raise DeploymentError("Existing River Oaks gallery is unavailable. Resolve it before deployment.")
        self.gallery_hashes = {}
        for media in self.gallery_before["media"]:
            for key in ("original", "url", "thumbnail"):
                path = media[key]
                if not re.fullmatch(r"/api/media/[a-f0-9-]{36}/(?:original|display|thumbnail)\?v=\d+", path):
                    raise DeploymentError("Unexpected gallery image URL.")
                self.gallery_hashes[path] = hashlib.sha256(self.get(LOCAL + path)).digest()
        self.say("Existing published River Oaks photos: " + str(len(self.gallery_before["media"])))
        self.get(PUBLIC + "/")
        self.uid = pwd.getpwnam(ACCOUNT).pw_uid
        self.gid = grp.getgrnam(ACCOUNT).gr_gid
        self.say("Preflight passed. Runtime configuration and the existing database will be reused.")

    def prepare(self):
        self.say("2/6 Downloading exact Git commit " + COMMIT + ".")
        if not self.releases.exists():
            self.releases.mkdir(mode=0o755)
            self.releases.chmod(0o755)
        self.release.mkdir(mode=0o755)
        self.release.chmod(0o755)
        os.chown(self.release, self.uid, self.gid)
        for args in (["init", "--quiet"], ["remote", "add", "origin", REPOSITORY],
                     ["fetch", "--depth=1", "origin", COMMIT], ["checkout", "--quiet", "--detach", "FETCH_HEAD"]):
            self.run(["git", "-C", self.release, *args], app_user=True)
        if self.run(["git", "-C", self.release, "rev-parse", "HEAD"], app_user=True, private=True) != COMMIT:
            raise DeploymentError("Downloaded source does not match the selected commit.")
        self.say("3/6 Installing dependencies and running lint, tests and the production build. Details are written to the log.")
        build_env = {**self.env, "NODE_ENV": "production", "CI": "true", "npm_config_cache": str(self.release / ".npm-cache")}
        self.run([self.npm, "ci", "--include=dev"], cwd=self.release, env=build_env, app_user=True, timeout=1200)
        self.run([self.npm, "run", "check"], cwd=self.release, env=build_env, app_user=True, timeout=1200)
        self.run(["git", "-C", self.release, "diff", "--exit-code", "HEAD", "--"], app_user=True)
        self.expected_index = (self.release / "dist/index.html").read_bytes()
        if TITLE not in html.unescape(self.expected_index.decode("utf-8")):
            raise DeploymentError("The built homepage is not the expected Land Power release.")
        (self.release / "dist/release.json").write_text(json.dumps({"application": "radiant-terra", "commit": COMMIT, "build": self.token}) + "\n")
        (self.release / "dist/release.json").chmod(0o644)
        for name, expected in MIGRATION_HASHES.items():
            if hashlib.sha256((self.release / "server" / name).read_bytes().replace(b"\r\n", b"\n")).hexdigest() != expected:
                raise DeploymentError("Migration changed after this helper was reviewed: " + name)
        self.migration_env["RADIANT_MIGRATION_HASHES"] = json.dumps(MIGRATION_HASHES)
        javascript = """
import {Pool} from 'pg';
const owner=new Pool({connectionString:process.env.MIGRATION_DATABASE_URL,connectionTimeoutMillis:10000});
const runtime=new Pool({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:10000});
try {
 const files=Object.keys(JSON.parse(process.env.RADIANT_MIGRATION_HASHES));
 const hashes=JSON.parse(process.env.RADIANT_MIGRATION_HASHES);
 const rows=(await owner.query('SELECT version,checksum FROM rt_schema ORDER BY version')).rows;
 if(!rows.some(r=>r.version===1)||!rows.some(r=>r.version===2)||rows.some(r=>r.version<1||r.version>files.length||r.checksum!==hashes[files[r.version-1]]))throw Error('Migration history needs review.');
 if((await owner.query('SELECT lower(btrim(login)) FROM rt_accounts GROUP BY lower(btrim(login)) HAVING count(*)>1')).rows.length)throw Error('Existing logins conflict under the new normalization.');
 if((await owner.query('SELECT 1 FROM rt_accounts WHERE login<>btrim(login) LIMIT 1')).rows.length)throw Error('Existing login whitespace needs review.');
 await runtime.query('SELECT 1 FROM rt_accounts LIMIT 1');
 console.log('Existing schema checksums and runtime database access verified.');
}finally{await owner.end();await runtime.end();}
"""
        self.run([self.node, "--input-type=module", "-e", javascript], cwd=self.release, env=self.migration_env, app_user=True, private=True, timeout=40)
        # The application can read the completed release but cannot modify its code.
        self.run(["chown", "-hR", "root:" + ACCOUNT, self.release])
        self.state("prepared")
        self.say("Build, application checks and database preflight passed. The previous application is still running.")

    def replace_current(self):
        if self.old_link is None:
            self.old_directory = self.releases / ("retained-existing-" + self.token)
            # This is a rename of existing files, not a new copy or database backup.
            self.current.rename(self.old_directory)
        temporary = self.base / (".current-next-" + self.token)
        temporary.symlink_to(self.release)
        os.replace(temporary, self.current)
        self.switched = True
        self.state("activated")

    def restore_current(self):
        if self.old_link is not None:
            temporary = self.base / (".current-restore-" + self.token)
            temporary.symlink_to(self.old_link)
            os.replace(temporary, self.current)
        elif self.old_directory and self.old_directory.exists():
            if self.current.is_symlink():
                self.current.unlink()
            self.old_directory.rename(self.current)
        self.switched = False

    def verify(self):
        if self.property("ActiveState") != "active":
            raise DeploymentError("The new application service is not active.")
        main_pid = self.property("MainPID")
        if not main_pid.isdecimal() or Path("/proc", main_pid, "cwd").resolve() != self.release.resolve():
            raise DeploymentError("The service process is not running from the selected release directory.")
        if b"NODE_ENV=production" not in Path("/proc", main_pid, "environ").read_bytes().split(b"\0"):
            raise DeploymentError("The running service is not in production mode.")
        self.verify_http()
        if hashlib.sha256(RUNTIME.read_bytes()).hexdigest() != self.runtime_digest:
            raise DeploymentError("Runtime configuration changed during deployment.")

    def verify_http(self):
        assets = ["/" + path.relative_to(self.release / "dist").as_posix()
                  for path in (self.release / "dist").rglob("*")
                  if path.is_file() and path.suffix in (".js", ".css", ".png", ".jpg", ".webp", ".svg")]
        for base in (LOCAL, PUBLIC):
            manifest = json.loads(self.get(base + "/release.json?release=" + self.token))
            if manifest.get("commit") != COMMIT or manifest.get("build") != self.token:
                raise DeploymentError("A URL is serving a different release: " + base)
            for path in ("/", "/portal?entry=employee", "/portal?entry=customer"):
                if self.get(base + path) != self.expected_index:
                    raise DeploymentError("Served page differs from the built release.")
            for path in assets:
                if hashlib.sha256(self.get(base + path)).digest() != hashlib.sha256((self.release / "dist" / path.lstrip("/")).read_bytes()).digest():
                    raise DeploymentError("Served asset mismatch: " + path)
            gallery = json.loads(self.get(base + "/api/gallery/grove"))
            if gallery_signature(gallery) != gallery_signature(self.gallery_before):
                raise DeploymentError("Published gallery metadata changed during deployment.")
            for path, expected in self.gallery_hashes.items():
                if hashlib.sha256(self.get(base + path)).digest() != expected:
                    raise DeploymentError("Existing gallery image bytes changed.")
            for path in ("/api/catalogue", "/api/site-visits/options", "/api/registration-options", "/api/campaign-promotion", "/api/public/venture-choices", "/api/ventures/grove", "/api/ventures/palm-springs"):
                json.loads(self.get(base + path))
            palm = json.loads(self.get(base + "/api/ventures/palm-springs"))
            if palm.get("venture", {}).get("id") != "palm-springs" or not palm.get("presentation", {}).get("page"):
                raise DeploymentError("Palm Springs published page is unavailable.")
            if len(palm.get("plots", [])) != 339:
                raise DeploymentError("Palm Springs numbered inventory is incomplete.")
            photos = json.loads(self.get(base + "/api/gallery/palm-springs"))
            if len(photos.get("media", [])) < 9:
                raise DeploymentError("Palm Springs gallery is incomplete.")
            for media in photos["media"]:
                path = media.get("url", "")
                if not re.fullmatch(r"/api/media/[a-f0-9-]{36}/display\?v=\d+", path):
                    raise DeploymentError("Unexpected Palm Springs image URL.")
                self.get(base + path)

    def publish_palm(self):
        self.say("Adding reviewed Palm Springs content and missing numbered plots; retaining existing edits.")
        self.run([self.node, "server/import-palm-springs.ts", "--database", "radiant_terra"],
                 cwd=self.release, env=self.migration_env, app_user=True, timeout=180)
        self.run([self.node, "server/import-palm-inventory.ts", "--database", "radiant_terra", "--apply"],
                 cwd=self.release, env=self.migration_env, app_user=True, timeout=180)

    def activate(self):
        self.say("4/6 Stopping only Radiant Terra briefly and applying the repository's transactional migration.")
        try:
            self.state("stopping")
            self.run(["systemctl", "stop", SERVICE], timeout=90)
            self.run([self.node, "--input-type=module", "-e", MIGRATION_PROGRAM], cwd=self.release, env=self.migration_env, app_user=True, timeout=300)
            self.migrated = True
            self.state("migrated")
            self.publish_palm()
            self.replace_current()
            self.say("5/6 Starting the new release and verifying both local and public URLs.")
            self.run(["systemctl", "start", SERVICE], timeout=90)
            last_error = None
            for attempt in range(8):
                try:
                    self.verify()
                    last_error = None
                    break
                except Exception as error:
                    last_error = error
                    time.sleep(2)
            if last_error:
                raise DeploymentError("New-release verification failed: " + str(last_error))
            self.state("ready")
        except BaseException as error:
            self.say("Deployment did not complete. Recovering the previous application release.")
            try:
                self.run(["systemctl", "stop", SERVICE], timeout=90)
                self.restore_current()
                self.run(["systemctl", "start", SERVICE], timeout=90)
                if self.property("ActiveState") != "active":
                    raise DeploymentError("Previous service did not become active.")
                self.state("application-restored")
                self.say("Previous application service is active. This is application-only recovery; successfully committed additive migrations and Palm Springs additions are not undone.")
            except BaseException as recovery_error:
                self.state("recovery-needs-attention")
                self.say("Recovery needs attention: " + str(recovery_error))
            raise error
        options = json.loads(self.get(LOCAL + "/api/registration-options"))
        self.say("Registration verification channels: " + ", ".join(options.get("channels", [])))
        if not options.get("channels"):
            self.say("Email/SMS verification is not configured. Existing sign-in is preserved; new self-registration requires a real provider.")
        self.say("Verified: schema versions 1-17, preserved existing records, unchanged gallery photos and runtime configuration.")
        self.say("6/6 RADIANT_UAT_READY " + COMMIT)
        self.say("Verified: " + PUBLIC + "/")
        self.say("Release: " + str(self.release))
        self.say("Existing accounts, passwords and runtime configuration were retained. Only reviewed Palm Springs content and missing plot records were added. No backup, reset, contact batch or external messaging activation was performed.")

    def deploy(self):
        self.preflight()
        self.prepare()
        self.activate()


def main():
    global COMMIT
    if len(sys.argv) != 2 or not re.fullmatch(r"[a-f0-9]{40}", sys.argv[1]):
        print("Usage: sudo python3 deploy-uat.py <40-character-commit>")
        return 2
    if os.geteuid() != 0:
        print("Run this on appserver1 using: sudo python3 deploy-uat.py")
        return 2
    COMMIT = sys.argv[1]
    os.umask(0o077)
    def interrupted(signum, _frame):
        raise DeploymentError("Interrupted by signal " + str(signum))
    signal.signal(signal.SIGTERM, interrupted)
    signal.signal(signal.SIGHUP, interrupted)
    deployer = Deployer()
    log_path = Path("/var/log") / ("radiant-terra-uat-deploy-" + deployer.token + ".log")
    with open("/run/lock/radiant-terra-uat-deploy.lock", "w") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            print("Another Radiant Terra deployment is running. No changes made.")
            return 1
        with log_path.open("x") as log_file:
            deployer.log_file = log_file
            deployer.say("Deployment log: " + str(log_path))
            try:
                deployer.deploy()
                return 0
            except BaseException as error:
                deployer.say("STOP: " + str(error))
                deployer.say("The latest release has NOT been confirmed live. Send the final error and this log path.")
                return 1


if __name__ == "__main__":
    sys.exit(main())
