import importlib.util
from pathlib import Path
from types import SimpleNamespace
import unittest
spec=importlib.util.spec_from_file_location('transcribe',Path(__file__).parents[1]/'transcribe.py')
module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
class SegmentContract(unittest.TestCase):
 def test_clips_to_actual_duration(self):
  self.assertEqual(module.normalize_segments([SimpleNamespace(start=2,end=15,text=' 教材 ')],10),[{'start':2.0,'end':10,'text':'教材'}])
 def test_silence_cannot_be_completed(self):
  with self.assertRaises(ValueError):module.normalize_segments([],10)
 def test_invalid_timestamps_rejected(self):
  with self.assertRaises(ValueError):module.normalize_segments([SimpleNamespace(start=-1,end=2,text='教材')],10)
if __name__=='__main__':unittest.main()
