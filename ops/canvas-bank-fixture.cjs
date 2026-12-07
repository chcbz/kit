'use strict';
module.exports=zip=>{
 const path=id=>'non_cc_assessments/'+id+'.xml.qti';
 const ref=id=>'<resource identifier="'+id+'" type="associatedcontent/imscc_xmlv1p1/learning-application-resource"><file href="'+path(id)+'"/></resource>';
 const manifest='<manifest xmlns="http://www.imsglobal.org/xsd/imsccv1p1/imscp_v1p1"><resources>'+['a','b','d'].map(ref).join('')+'</resources></manifest>';
 const qti=content=>'<questestinterop xmlns="http://www.imsglobal.org/xsd/ims_qtiasiv1p2">'+content+'</questestinterop>';
 return zip([
  ['imsmanifest.xml',manifest,8],
  [path('a'),qti('<objectbank><item/><item/></objectbank>'),8],
  [path('b'),qti('<assessment><section><item/></section></assessment>'),0],
  [path('c'),qti('<objectbank><item/></objectbank>'),8],
  ['unrelated/course-media.bin','Not part of the inventory.',0]
 ]);
};
