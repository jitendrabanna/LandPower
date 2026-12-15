"""Mocked systemd activation checks; never contacts UAT."""
import importlib.util
from pathlib import Path
import sys
import types
import unittest
from unittest.mock import Mock, patch
if sys.platform == 'win32':
    for name in ('pwd', 'grp', 'fcntl'):
        sys.modules[name] = types.ModuleType(name)
spec = importlib.util.spec_from_file_location('deploy', Path(__file__).with_name('deploy-marketing-uat.py'))
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

import json
import tempfile
from unittest.mock import call

class ReleaseTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        m.COMMIT, m.MODE = 'a'*40, 'deploy'
        m.CAMPAIGN, m.REVISION = 'manual-id', 1
        self.d = m.Deployer(self.directory.name)
        self.d.installed = m.BASELINE
        for op in ('run','say','state','preflight','verify','prepare','replace_current','restore_current','backup'):
            setattr(self.d, op, Mock())
        self.d.property = Mock(return_value='active')
        self.d.owner='postgres'

    def test_schema_and_storage_required(self):
        for raw in ('', '{"db":"radiant_terra","schema":[]}'):
            self.d.run.return_value=raw
            with self.assertRaises(m.DeploymentError): self.d.storage()

    def test_missing_backup_never_stops_service(self):
        self.d.backup.side_effect=m.DeploymentError("missing")
        with self.assertRaises(m.DeploymentError): self.d.deploy()
        self.d.run.assert_not_called()
        self.d.replace_current.assert_not_called()

    def test_inspection_does_not_activate(self):
        m.MODE='inspect'
        self.d.deploy()
        self.d.prepare.assert_not_called()
        self.d.backup.assert_not_called()

    def test_target_service_only(self):
        self.d.deploy()
        self.d.backup.assert_called_once()
        self.assertEqual(self.d.run.call_args_list,[
            call(['systemctl','stop',m.SERVICE],timeout=90),
            call(['systemctl','start',m.SERVICE],timeout=90)])
        self.d.state.assert_any_call('pending-campaign-verification')

    def test_failed_checks_restore_release(self):
        self.d.verify.side_effect=m.DeploymentError("wrong release")
        with patch.object(m.time,'sleep'), self.assertRaises(m.DeploymentError): self.d.deploy()
        self.d.restore_current.assert_called_once()
        self.d.state.assert_any_call('application-restored')

    def test_restart_requires_exact_row_and_unchanged_originals(self):
        self.d.installed=m.COMMIT
        token=self.d.token
        (self.d.current/'dist').mkdir(parents=True)
        (self.d.current/'dist/release.json').write_text(json.dumps({'build':token}))
        old={'id':'legacy','membership':False,'digest':'prior'}
        (self.d.base/('campaigns-before-'+token+'.json')).write_text(json.dumps([old]))
        row={'id':m.CAMPAIGN,'membership':True,'revision':1,'status':'Active','digest':'new','valid':True}
        for snapshot in ([old],[old,row,row],[old,dict(row,status='Paused')],[old,dict(row,revision=2)],[dict(old,digest='changed'),row]):
            self.d.snapshot=snapshot
            with self.assertRaises(m.DeploymentError): self.d.restart()
        self.d.run.assert_not_called()
        self.d.snapshot=[old,row]
        self.d.storage=Mock(return_value=self.d.snapshot)
        self.d.get=Mock(side_effect=lambda url:json.dumps({'commit':m.COMMIT,'promotion':row}))
        self.d.restart()
        self.d.run.assert_called_once_with(['systemctl','restart',m.SERVICE],timeout=90)

if __name__=='__main__':
    unittest.main()
