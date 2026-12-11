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
class MergeContract(unittest.TestCase):
 def seg(self,start,end,text):return {'start':start,'end':end,'text':text}
 def test_merges_sentences_until_a_limit_would_be_exceeded(self):
  merged=module.merge_segments([self.seg(0,10,'甲'*10),self.seg(10,20,'乙'*10),self.seg(20,50,'丙'*10)],max_chars=220,max_sentences=6,max_seconds=45)
  self.assertEqual(merged,[self.seg(0,20,'甲'*10+'乙'*10),self.seg(20,50,'丙'*10)])
 def test_sentence_and_char_limits(self):
  sentences=[self.seg(i,i+1,'字') for i in range(7)]
  self.assertEqual([len(m['text']) for m in module.merge_segments(sentences,max_chars=220,max_sentences=6,max_seconds=45)],[6,1])
  self.assertEqual(len(module.merge_segments([self.seg(0,1,'a'*150),self.seg(1,2,'b'*100)],max_chars=220,max_sentences=6,max_seconds=45)),2)
 def test_a_long_sentence_is_never_split(self):
  self.assertEqual(module.merge_segments([self.seg(0,90,'長'*300)],max_chars=220,max_sentences=6,max_seconds=45),[self.seg(0,90,'長'*300)])
 def test_latin_words_keep_a_space(self):
  self.assertEqual(module.merge_segments([self.seg(0,1,'primary'),self.seg(1,2,'key')],max_chars=220,max_sentences=6,max_seconds=45)[0]['text'],'primary key')
if __name__=='__main__':unittest.main()
