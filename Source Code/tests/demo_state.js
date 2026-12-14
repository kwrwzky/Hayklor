// Turns a fresh state into a "lived-in" one for visual review (used only by the screenshot scripts).
(function(){
  var s = JSON.parse(localStorage.getItem('life-os-state-v1'));
  var now = Date.now(), H = 3600e3;
  s.cycleNumber = 13;
  s.cycleStartISO = new Date(now - 30.4*H).toISOString();
  s.dailyWindowStartISO = new Date(now - 6.4*H).toISOString();
  var pcts = { task1:84, task2:46, task3:31, task4:63, task5:22, task6:8, task7:71, task8:55, task9:38, task10:92, task11:67, task12:44, task13:18 };
  Object.keys(pcts).forEach(function(k){ s.stats[k] = pcts[k] / s.fronts[k].tickRate; });
  var ratios = [.5,.75,.75,1,.5,.75,1,1,.75,1,.75,1];
  s.cycleHistory = ratios.map(function(r,i){ return { n:i+1, ratio:r }; });
  s.currentAssignment = { fixed:['task1'], groups:{ alt:'task3', rot:'task4', muscle:'task7' }, companions:{ alt:null, rot:null, muscle:'task10' }, labels:{ alt:'مجموعة تبادل (كل دورتين)', rot:'مجموعة تدوير (كل ٣ دورات)', muscle:'مجموعة مع جبهة مرافقة' } };
  s.cycleFlags = { fixed:{ task1:true }, groups:{ alt:false, rot:true, muscle:false }, free:false, rec:{} };
  s.dailyFlags = { task11:[true], task12:[false], task13:[true,true,false,false,false] };
  s.totalLogged = 87;
  s.notes = { task1:'خطة الدورة: ساعتان مركّزة يوميًا.\nمصدر: https://example.com/guide', task7:'زيادة الوزن 2.5 كغ' };
  s.lastBackupISO = new Date(now - 3*24*H).toISOString();
  localStorage.setItem('life-os-state-v1', JSON.stringify(s));
})();
