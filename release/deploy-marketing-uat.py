#!/usr/bin/env python3
"""Deploy the reviewed LandPower commit to the existing Radiant Terra UAT.
UAT only. Verify the persistent database, create a checked archive, and switch code.
Campaign publication requires the separate authenticated staff utility.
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
BASELINE = "172182d6c7945b5e4e27d00d84c7dcb0e294aa84"
REVIEWED_MAP = 'https://www.google.com/maps/embed?pb=!1m14!1m12!1m3!1d1387.838593137215!2d83.53452504475999!3d18.03592878384852!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!5e1!3m2!1sen!2sae!4v1797251431862!5m2!1sen!2sae'
MIGRATION_HASHES = {'schema.sql': '6f0995e9dd7db8db258b859aadabf486e63a1b7218214e3ffb735213cc6ce361',
 'phase2.sql': '62e3fe6f7cbb7dcc0ff1fd13324b391a8018d32703bacd02ac397d69deb5264f',
 'customer-verification.sql': 'df07d959a64f52286044fafb8476f3c2b1698217613f2a6213e3e0d881c96be8',
 'site-visits.sql': '61d928be23f43a8d81cc496d7b7de814b95f19eb2795b9b7502f71f1d1f2d3cc',
 'simplified-signup.sql': 'fc2857660670173f274ba325d703d782aed11a3d0a6b02dba41b4b2a84eae66c',
 'account-access.sql': 'cad4681eb16695a7f0381b0cd435baee2cdbb390cca74cfd2bbf03a273a2c5c3',
 'admin-users.sql': 'c4a53d72f65be7c244906f57a3f1e9cd75faebac8d95751c799874342955c427',
 'gallery-capacity.sql': '31ef3ba4b0202025f2d8746b3799bd62b11ea012b08f3105b04cf29cd47cd36e',
 'public-translations.sql': '09166ed7268fc7ef03711c9edb7b7c3687dc717541589a7b92a1799ba99a3452',
 'request-workspace.sql': '5dd162c85af57fab95131a99bf5d73d2051f437ad0dd7aacbba0c4bf58e4b81c',
 'sales-workspace.sql': 'da90debdbb0d61f48bae62af29c780df2dd25167cb6c6c2988cb3534430c36f1',
 'request-integrations.sql': 'eed171d8a8825d76f79f79a293578536abc4ab39ee8a9feef167e7f9f0d9366c',
 'venture-content.sql': '81d3b565be93eb431c754f7e2ae72b7a51de18244c6d764e14f1c95bf1737250',
 'account-contacts.sql': '32038feba4f0edfbb07099d89310daeb4a420d9a7929ae5480dd2596927ac03c',
 'bot-protection.sql': 'd898682228579283acb3579abaa386d193e419f9346132f1040540e57cc82855',
 'whatsapp.sql': 'dbcb0ec6b765851b24ff7f630ca0fcfd409810f24b9a4ecfab43e5e1b0d1840d',
 'whatsapp-routing.sql': '23d41ab9725139e7365b18b7823a769f3fc9a0c719d0dd68cc5d20b004577f5a',
 'website-appearance.sql': '0b1cfb6523623ea718d89e48bbebe1ca5ea46b3b4b466534443302f284f50fac',
 'portfolio-metadata.sql': 'c3912873dcd99ca80c3610458d749743c0e39f60b41de95292d131ef94a8565c',
 'customer-access.sql': '08e4d0eb6a5dbad4e9b1e4dfbb332b665c057b30c8927761c170b314b2a2ce52'}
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
        self.say("1/6 Checking the existing Radiant Terra service and database.")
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
                raise DeploymentError("Service has a " + hook + " hook that must be reviewed before this deployment. No service changes made.")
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
        keys = ["DATABASE_URL", "APP_ORIGIN", "PORT", "NODE_ENV"]
        # Match systemd precedence: EnvironmentFile values override Environment.
        # Read only the required keys; never echo the service's environment.
        inline = dict(item.split("=", 1) for item in shlex.split(self.property("Environment")) if "=" in item)
        runtime = {key: inline.get(key, "") for key in keys}
        javascript = "console.log(JSON.stringify(Object.fromEntries(" + json.dumps(keys) + ".filter(k=>process.env[k]!==undefined).map(k=>[k,process.env[k]]))))"
        file_values = json.loads(self.run([self.node, "--env-file=" + str(RUNTIME), "-e", javascript], env={"PATH": self.env["PATH"]}, private=True))
        runtime.update(file_values)
        for name in ("DATABASE_URL",):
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
        self.owner = values.get("POSTGRES_USER", "postgres")
        pgdata = Path(values.get("PGDATA", "/var/lib/postgresql/data"))
        if not any(m["Type"] in ("volume", "bind") and
                   pgdata.is_relative_to(m["Destination"]) and m["RW"] for m in container["Mounts"]):
            raise DeploymentError("PostgreSQL persistent data volume not confirmed.")
        url = database_url(runtime["DATABASE_URL"])
        if url.username != "radiant_app" or url.query or values.get("POSTGRES_DB",self.owner) != "radiant_terra":
            raise DeploymentError("Unexpected runtime database configuration.")
        pid = self.property("MainPID")
        if not pid.isdecimal() or Path("/proc", pid, "cwd").resolve() != resolved:
            raise DeploymentError("Current service directory differs from the installed release.")
        if ("DATABASE_URL="+runtime["DATABASE_URL"]).encode() not in Path("/proc",pid,"environ").read_bytes().split(b"\0"):
            raise DeploymentError("The running service's database URL differs from the configured URL.")
        self.snapshot = self.storage()
        self.say("Confirmed persistent radiant_terra, schema 20, journey row 1. Campaigns: " +
                 str(len(self.snapshot)) + ", Radian One matches: " +
                 str(sum(c["membership"] for c in self.snapshot)))
        manifest = json.loads(self.get(LOCAL + "/release.json"))
        self.installed = manifest.get("commit")
        if self.installed not in (BASELINE, COMMIT):
            raise DeploymentError("UAT changed. Review the live commit first: " + str(manifest.get("commit")))
        if COMMIT == BASELINE and MODE != "inspect":
            raise DeploymentError("Specify the new UAT commit, not the previous release.")
        self.check_palm_source()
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
                     ["fetch", "--depth=3", "origin", "refs/heads/uat"], ["checkout", "--quiet", "--detach", "FETCH_HEAD"]):
            self.run(["git", "-C", self.release, *args], app_user=True)
        if self.run(["git", "-C", self.release, "rev-parse", "HEAD"], app_user=True, private=True) != COMMIT:
            raise DeploymentError("Downloaded source does not match the selected commit.")
        parents = self.run(["git", "-C", self.release, "show", "-s", "--format=%P", "HEAD"], app_user=True, private=True)
        # The compact-width follow-up must be on the reviewed B6-05 release.
        if parents != "937e523bb82527fdbb4ccc9e8f0bbd7d75dbde26":
            raise DeploymentError("Unexpected UAT parent. Review branch history.")
        grandparent = self.run(["git", "-C", self.release, "show", "-s", "--format=%P", parents],
                               app_user=True, private=True)
        if grandparent != BASELINE:
            raise DeploymentError("The original UAT base does not match the installed application.")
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
        self.run([self.node, "--test", "release/radian-one.test.mjs"], cwd=self.release, app_user=True)
        self.run(["chown", "-hR", "root:" + ACCOUNT, self.release])
        self.state("prepared")

    def storage(self):
        # Never return a customer, account, or the complete journey. Read only hashes
        # and the campaign fields necessary to check publication and preservation.
        query = """
        SELECT json_build_object(
          'db',current_database(),
          'schema',(SELECT json_agg(json_build_array(version,checksum) ORDER BY version) FROM rt_schema),
          'campaigns',(SELECT coalesce(json_agg(json_build_object(
              'digest',encode(sha256(convert_to(c::text,'UTF8')),'hex'),
              'id',c->>'id','revision',c->'revision','status',c->>'status',
              'membership',coalesce(c->>'id'='radian-one-membership' OR
                lower(regexp_replace(btrim(c->>'title'),'[[:space:]]+',' ','g'))='radian one membership', false),
              'valid',c->>'kind'='membership' AND c->>'ventureId'='palm-springs'
                AND c->'targetPlotIds'='[]'::jsonb AND c->'discountBasisPoints'='null'::jsonb
            ) ORDER BY c->>'id'),'[]'::json)
            FROM jsonb_array_elements(state#>'{catalog,marketing,campaigns}') c))
        FROM rt_demo_journey WHERE id=1 AND jsonb_typeof(state#>'{catalog,marketing,campaigns}')='array'
          AND jsonb_typeof(state->'workspace')='object'
          AND EXISTS (SELECT 1 FROM jsonb_array_elements(state#>'{catalog,ventures}') v WHERE v->>'id'='palm-springs')
        """
        raw = self.run(["docker","exec",CONTAINER,"psql","-XAtq","-v","ON_ERROR_STOP=1",
                        "-U",self.owner,"-d","radiant_terra","-c",query], private=True)
        if not raw:
            raise DeploymentError("Missing journey row 1, campaign store, or Palm Springs. Stop for approved provisioning.")
        report = json.loads(raw)
        if report["db"] != "radiant_terra" or report["schema"] != [list(x) for x in enumerate(MIGRATION_HASHES.values(),1)]:
            raise DeploymentError("Unexpected database or schema history. No migrations attempted.")
        return report["campaigns"]

    def backup(self):
        directory = Path("/var/backups/radiant-terra-uat")
        directory.mkdir(mode=0o700, parents=True, exist_ok=True)
        if directory.is_symlink() or directory.stat().st_uid != 0 or directory.stat().st_mode & 0o077:
            raise DeploymentError("Expected a private root-owned backup directory.")
        archive = directory / (COMMIT[:12]+"-"+self.token+".dump")
        docker = ["docker","exec","-i",CONTAINER]
        with archive.open("xb") as output:
            subprocess.run(docker+["pg_dump","-Fc","-U",self.owner,"-d","radiant_terra"],
                           stdout=output, stdin=subprocess.DEVNULL, check=True,timeout=900)
            output.flush()
            os.fsync(output.fileno())
        with archive.open("rb") as data:
            listing = subprocess.run(docker+["pg_restore","--list"],stdin=data,
                                     stdout=subprocess.PIPE,check=True,timeout=120).stdout
            if b"TABLE DATA public rt_demo_journey " not in listing:
                raise DeploymentError("Backup is missing the stored journey.")
        with archive.open("rb") as data:
            subprocess.run(docker+["pg_restore","--file=/dev/null"],stdin=data,check=True,timeout=900)
        if self.snapshot != self.storage():
            raise DeploymentError("Campaigns changed during backup. Review before retrying.")
        with archive.open("rb") as data:
            hasher = hashlib.sha256()
            for block in iter(lambda: data.read(1024*1024), b""):
                hasher.update(block)
            digest = hasher.hexdigest()
        self.say("UAT_BACKUP_CHECKED "+str(archive)+" sha256="+digest)
        self.record = self.base / ("campaigns-before-"+self.token+".json")
        with self.record.open("x") as evidence:
            json.dump(self.snapshot,evidence)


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
            for path in ("/api/catalogue", "/api/site-visits/options", "/api/campaign-promotion", "/api/public/venture-choices", "/api/ventures/grove", "/api/ventures/palm-springs"):
                json.loads(self.get(base + path))
            self.verify_settings(base)
            palm = json.loads(self.get(base + "/api/ventures/palm-springs"))
            if palm.get("presentation", {}).get("page", {}).get("location", {}).get("embedUrl") != REVIEWED_MAP:
                raise DeploymentError("Palm Springs is not serving the reviewed location map.")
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

    def verify_settings(self, base):
        access = json.loads(self.get(base + "/api/public/customer-access"))
        appearance = json.loads(self.get(base + "/api/public/appearance"))
        if not isinstance(access.get("customerLoginEnabled"), bool) or not isinstance(appearance.get("homeHeroAnimationEnabled"), bool):
            raise DeploymentError("Public website settings could not be verified.")
        self.login_enabled = access["customerLoginEnabled"]
        if self.login_enabled:
            json.loads(self.get(base + "/api/registration-options"))
        listings = json.loads(self.get(base + "/api/website/ventures"))
        by_id = {v["id"]: v for v in listings}
        for venture, location in (("grove", "Ragolu, Srikakulam"), ("palm-springs", "Bhogapuram, Visakhapatnam")):
            entry = by_id.get(venture, {})
            if entry.get("status") != "ongoing" or entry.get("location") != location:
                raise DeploymentError("Check the published portfolio entry for " + venture)

    def check_palm_source(self):
        palm = json.loads(self.get(LOCAL + "/api/ventures/palm-springs"))
        url = palm.get("presentation", {}).get("page", {}).get("location", {}).get("embedUrl")
        if url != REVIEWED_MAP or len(palm.get("plots", [])) != 339:
            raise DeploymentError("Palm Springs map or inventory changed. Review before deployment.")
        if len(json.loads(self.get(LOCAL + "/api/gallery/palm-springs")).get("media", [])) < 9:
            raise DeploymentError("Existing Palm Springs gallery needs review.")

    def restart(self):
        if self.installed != COMMIT:
            raise DeploymentError("Expected the reviewed application commit before restarting.")
        build = json.loads((self.current / "dist/release.json").read_text())["build"]
        if not re.fullmatch(r"[0-9]{8}T[0-9]{6}Z-[a-f0-9]{6}",build):
            raise DeploymentError("Invalid release build ID.")
        before = json.loads((self.base / ("campaigns-before-"+build+".json")).read_text())
        members = [r for r in self.snapshot if r["membership"] or r["id"] == CAMPAIGN]
        if (len(members) != 1 or members[0]["id"] != CAMPAIGN or not members[0]["valid"] or
                members[0]["status"] != "Active" or members[0]["revision"] != REVISION):
            raise DeploymentError("Missing, conflicting, inactive or duplicate membership. No restart.")
        prior = {r["id"]:r["digest"] for r in before}
        current = {r["id"]:r["digest"] for r in self.snapshot}
        if len(current) != len(self.snapshot) or set(current) != set(prior)|{CAMPAIGN} or not prior.items() <= current.items():
            raise DeploymentError("Campaigns changed outside the expected creation. Inspect history.")
        self.run(["systemctl","restart",SERVICE],timeout=90)
        for attempt in range(12):
            try:
                for base in (LOCAL,PUBLIC):
                    selected = json.loads(self.get(base+"/api/campaign-promotion")).get("promotion") or {}
                    if (selected.get("id"),selected.get("revision")) != (CAMPAIGN,REVISION):
                        raise DeploymentError("Anonymous campaign selection differs after restart.")
                    if json.loads(self.get(base+"/release.json")).get("commit") != COMMIT:
                        raise DeploymentError("Release changed.")
                if self.storage() != self.snapshot or self.property("ActiveState") != "active":
                    raise DeploymentError("Service state or campaigns changed during restart.")
                self.say("UAT_RESTART_CHECKED "+COMMIT+" "+CAMPAIGN+" "+str(REVISION))
                return
            except Exception:
                if attempt == 11:
                    raise
                time.sleep(2)

    def activate(self):
        self.say("4/6 Switching the UAT application only.")
        try:
            self.state("stopping")
            self.run(["systemctl", "stop", SERVICE], timeout=90)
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
            self.state("pending-campaign-verification")
        except BaseException as error:
            self.say("Deployment did not complete. Recovering the previous application release.")
            try:
                self.run(["systemctl", "stop", SERVICE], timeout=90)
                self.restore_current()
                self.run(["systemctl", "start", SERVICE], timeout=90)
                if self.property("ActiveState") != "active":
                    raise DeploymentError("Previous service did not become active.")
                self.state("application-restored")
                self.say("Previous application service is active. No data changes were attempted.")
            except BaseException as recovery_error:
                self.state("recovery-needs-attention")
                self.say("Recovery needs attention: " + str(recovery_error))
            raise error
        self.say("Customer login: " + ("ON" if getattr(self, "login_enabled", False) else "OFF (guest requests)"))
        self.say("Verified schema through version 20, portfolio, Palm Springs map, gallery and runtime configuration.")
        self.say("6/6 UAT_CODE_ONLY_PENDING_CAMPAIGN " + COMMIT)
        self.say("Verified: " + PUBLIC + "/")
        self.say("Release: " + str(self.release))
        self.say("Existing accounts, passwords and runtime configuration were retained. Existing plot inventory was retained. No reset, contact batch or external messaging activation was performed.")

    def deploy(self):
        self.preflight()
        if MODE == "inspect":
            return
        if MODE == "restart":
            return self.restart()
        if self.installed == COMMIT:
            raise DeploymentError("Already installed. Check the backup and continue the staff review.")
        self.prepare()
        self.backup()
        self.activate()


def main():
    global COMMIT, MODE, CAMPAIGN, REVISION
    if (len(sys.argv) not in (3,5) or not re.fullmatch(r"[a-f0-9]{40}",sys.argv[2]) or
            sys.argv[1] not in ("inspect","deploy","restart") or (sys.argv[1]=="restart") != (len(sys.argv)==5)):
        print("Usage: sudo python3 deploy-marketing-uat.py inspect|deploy|restart COMMIT [ID REVISION]")
        return 2
    MODE, COMMIT = sys.argv[1:3]
    if MODE == "restart":
        if not re.fullmatch(r"[a-zA-Z0-9_-]{1,140}",sys.argv[3]) or not sys.argv[4].isdecimal():
            return 2
        CAMPAIGN, REVISION = sys.argv[3],int(sys.argv[4])
    if os.geteuid() != 0:
        raise DeploymentError("Run on the approved UAT host with sudo.")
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
                deployer.say("STOP: " + (str(error) if isinstance(error,DeploymentError) else type(error).__name__))
                deployer.say("The latest release has NOT been confirmed live. Send the final error and this log path.")
                return 1


if __name__ == "__main__":
    sys.exit(main())
