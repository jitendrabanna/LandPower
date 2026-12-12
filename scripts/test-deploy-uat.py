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
spec = importlib.util.spec_from_file_location('deploy', Path(__file__).with_name('deploy-uat.py'))
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

class ActivationTests(unittest.TestCase):
    def setUp(self):
        self.d = m.Deployer()
        for name in ('say', 'state', 'replace_current', 'restore_current', 'run', 'verify', 'publish_palm'):
            setattr(self.d, name, Mock())
        self.d.migration_env = {}
        self.d.property = Mock(return_value='active')
        self.d.get = Mock(return_value=b'{"channels": []}')

    def test_build_failure_leaves_running_service_untouched(self):
        self.d.preflight = Mock()
        self.d.prepare = Mock(side_effect=m.DeploymentError('build failed'))
        with self.assertRaises(m.DeploymentError): self.d.deploy()
        self.d.run.assert_not_called()

    def test_migration_failure_recovers_without_switching(self):
        def run(command, **kwargs):
            if m.MIGRATION_PROGRAM in command: raise m.DeploymentError('migration rolled back')
        self.d.run.side_effect = run
        with self.assertRaises(m.DeploymentError): self.d.activate()
        self.d.replace_current.assert_not_called()
        self.d.restore_current.assert_called_once()
        self.assertFalse(self.d.migrated)

    def test_success_runs_only_target_service_and_transactional_migrations(self):
        self.d.activate()
        calls = [c.args[0] for c in self.d.run.call_args_list]
        self.assertEqual([c for c in calls if c[0] == 'systemctl'], [['systemctl', 'stop', m.SERVICE], ['systemctl', 'start', m.SERVICE]])
        self.assertTrue(any(m.MIGRATION_PROGRAM in c for c in calls))
        self.d.restore_current.assert_not_called()
        self.assertTrue(self.d.migrated)

    def test_palm_import_failure_restores_previous_application(self):
        self.d.publish_palm.side_effect = m.DeploymentError('content conflict')
        with self.assertRaises(m.DeploymentError): self.d.activate()
        self.d.replace_current.assert_not_called()
        self.d.restore_current.assert_called_once()
        self.assertTrue(self.d.migrated)

    def test_failed_health_check_restores_code_and_reports_schema_status(self):
        self.d.verify.side_effect = m.DeploymentError('health check failed')
        with patch.object(m.time, 'sleep'), self.assertRaises(m.DeploymentError): self.d.activate()
        self.d.restore_current.assert_called_once()
        self.assertTrue(self.d.migrated)
        self.d.state.assert_any_call('application-restored')


class GalleryCompatibilityTests(unittest.TestCase):
    def setUp(self):
        self.row = dict(id='photo', ventureId='grove', title='Entrance', caption='', alt='Gate',
                        category='Entrance', cover=True, hero=True, width=10, height=10,
                        url='/display?v=1', thumbnail='/thumbnail?v=1', original='/original?v=1')
        self.old = dict(ventureId='grove', revision=1, media=[dict(self.row, position=1, state='published', revision=1)])
        self.new = dict(ventureId='grove', revision=1, media=[self.row.copy()])

    def test_old_and_new_public_projection_are_compatible(self):
        self.assertEqual(m.gallery_signature(self.old), m.gallery_signature(self.new))

    def test_public_content_or_photo_loss_is_detected(self):
        for field, value in [('title', 'Changed'), ('cover', False), ('url', '/different')]:
            altered = dict(self.new, media=[dict(self.row, **{field: value})])
            self.assertNotEqual(m.gallery_signature(self.old), m.gallery_signature(altered))
        self.assertNotEqual(m.gallery_signature(self.old), m.gallery_signature(dict(self.new, media=[])))

    def test_existing_translation_change_is_detected(self):
        first = dict(self.new, media=[dict(self.row, translations={'te': 'original'})])
        changed = dict(self.new, media=[dict(self.row, translations={'te': 'changed'})])
        self.assertNotEqual(m.gallery_signature(first), m.gallery_signature(changed))

if __name__ == '__main__': unittest.main(verbosity=2)
