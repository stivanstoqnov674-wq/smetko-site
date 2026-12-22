/* Сметко: данъчен календар. Чисти функции, без DOM. */
(function (root) {
  'use strict';
  // Почивни дни по чл. 154 от Кодекса на труда. По ал. 2 празник в събота или неделя (без Великден) се почива
  // в следващите работни дни: 4 май за 1 май (както през 2021 г.), 27 и 28 декември за Коледа.
  var HOLIDAYS = {
    2027: ['2027-01-01','2027-03-03','2027-04-30','2027-05-01','2027-05-02','2027-05-03','2027-05-04','2027-05-06','2027-05-24',
           '2027-09-06','2027-09-22','2027-12-24','2027-12-25','2027-12-26','2027-12-27','2027-12-28'],
    2028: ['2028-01-01','2028-01-03']
  };
  function pad(n){return (n<10?'0':'')+n;}
  function iso(d){return d.getUTCFullYear()+'-'+pad(d.getUTCMonth()+1)+'-'+pad(d.getUTCDate());}
  function date(y,m,d){return new Date(Date.UTC(y,m-1,d));}
  function lastDay(y,m){return new Date(Date.UTC(y,m,0)).getUTCDate();}
  function isOff(d){var w=d.getUTCDay(); var h=HOLIDAYS[d.getUTCFullYear()]||[]; return w===0||w===6||h.indexOf(iso(d))>=0;}
  /** Ако срокът е в неработен ден, изтича в първия следващ работен ден. */
  function shift(d){var x=new Date(d.getTime()); while(isOff(x)) x.setUTCDate(x.getUTCDate()+1); return x;}
  var MONTHS=['януари','февруари','март','април','май','юни','юли','август','септември','октомври','ноември','декември'];

  var PROFILES = {
    self: 'Самоосигуряващ се (свободна професия, ЕТ, управител)',
    freelance: 'Доходи от свободна професия или граждански договори',
    et: 'Едноличен търговец (ЕТ)',
    company: 'Фирма (ЕООД, ООД)',
    vat: 'Регистриран по ДДС'
  };

  function build(year, profiles) {
    var p = {}; (profiles||[]).forEach(function(k){p[k]=true;});
    var list = [];
    function add(y,m,d,title,detail,who){ var legal=date(y,m,d); var due=shift(legal);
      list.push({legal:iso(legal), due:iso(due), shifted:iso(legal)!==iso(due), title:title, detail:detail, who:who}); }
    if (p.self) for (var m=1;m<=12;m++){ var ny=m===12?year+1:year, nm=m===12?1:m+1;
      // вноските за декември предходната година се внасят до 25 януари
      add(ny,nm,25,'Осигуровки за '+MONTHS[m-1],'Внасяне на осигурителните вноски на самоосигуряващо се лице за '+MONTHS[m-1]+' '+year+' г.','self'); }
    if (p.self) add(year,1,25,'Осигуровки за декември '+(year-1),'Внасяне на вноските за декември '+(year-1)+' г.','self');
    if (p.vat) for (var v=1;v<=12;v++){ var vy=v===12?year+1:year, vm=v===12?1:v+1;
      add(vy,vm,14,'ДДС за '+MONTHS[v-1],'Справка-декларация по ЗДДС и плащане на ДДС за '+MONTHS[v-1]+' '+year+' г.','vat'); }
    if (p.vat) add(year,1,14,'ДДС за декември '+(year-1),'Справка-декларация и плащане на ДДС за декември '+(year-1)+' г.','vat');
    if (p.freelance){
      add(year,4,30,'Авансов данък за I тримесечие','Авансов данък и декларация по чл. 55 ЗДДФЛ за януари–март (свободна професия, наем от физическо лице).','freelance');
      add(year,7,31,'Авансов данък за II тримесечие','Авансов данък за април–юни.','freelance');
      add(year,10,31,'Авансов данък за III тримесечие','Авансов данък за юли–септември. За IV тримесечие авансов данък не се внася.','freelance');
      add(year,3,31,'Отстъпка 5% по годишната декларация','Подадена по електронен път и платена до 31 март декларация по чл. 50 ЗДДФЛ дава 5% отстъпка от данъка за доплащане (до 255,65 €).','freelance');
      add(year,4,30,'Годишна данъчна декларация (чл. 50 ЗДДФЛ)','Декларация за доходите от '+(year-1)+' г., плащане на данъка и доплащане на осигуровките. Приема се от 10 януари.','freelance');
    }
    if (p.et) add(year,6,30,'Годишна декларация на ЕТ','Годишна данъчна декларация по чл. 50 ЗДДФЛ на едноличен търговец и плащане на данъка за '+(year-1)+' г.','et');
    if (p.company){
      add(year,6,30,'Годишна декларация по ЗКПО','Годишна данъчна декларация, годишен отчет за дейността и плащане на корпоративния данък за '+(year-1)+' г.','company');
      add(year,9,30,'Последен срок за коригираща декларация','Коригиране на годишната декларация по ЗКПО за '+(year-1)+' г.','company');
    }
    list.sort(function(a,b){return a.due<b.due?-1:a.due>b.due?1:0;});
    return list;
  }

  function icsEscape(s){return String(s).replace(/\\/g,'\\\\').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/\n/g,'\\n');}
  /** Редовете в .ics са до 75 байта (RFC 5545); по-дългите продължават на нов ред с интервал. */
  function fold(line){
    var res='', size=0;
    Array.from(line).forEach(function(c){ var b=c.charCodeAt(0)<128?1:c.length>1?4:c.charCodeAt(0)<2048?2:3;
      if(size+b>75){res+='\r\n ';size=1;} res+=c;size+=b; });
    return res;
  }
  /** iCalendar файл с напомняне 3 дни преди всеки срок. */
  function toICS(list, stamp) {
    stamp = stamp || '20261222T000000Z';
    var out=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Smetko//Danachen kalendar//BG','CALSCALE:GREGORIAN','METHOD:PUBLISH','X-WR-CALNAME:Данъчни срокове (Сметко)'];
    list.forEach(function(e,i){ var d=e.due.replace(/-/g,'');
      var end=iso(new Date(Date.UTC(+e.due.slice(0,4),+e.due.slice(5,7)-1,+e.due.slice(8,10)+1))).replace(/-/g,'');
      out.push('BEGIN:VEVENT','UID:'+d+'-'+e.who+'-'+i+'@smetko','DTSTAMP:'+stamp,'DTSTART;VALUE=DATE:'+d,'DTEND;VALUE=DATE:'+end,
        'SUMMARY:'+icsEscape(e.title),'DESCRIPTION:'+icsEscape(e.detail+(e.shifted?' Законовият срок е '+e.legal+', но е неработен ден.':'')),
        'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+icsEscape(e.title),'TRIGGER:-P3D','END:VALARM','END:VEVENT');
    });
    out.push('END:VCALENDAR'); return out.map(fold).join('\r\n')+'\r\n';
  }

  var api={PROFILES:PROFILES,HOLIDAYS:HOLIDAYS,build:build,toICS:toICS,shift:function(s){return iso(shift(new Date(s+'T00:00:00Z')));}};
  if (typeof module==='object'&&module.exports) module.exports=api; else root.SmetkoDeadlines=api;
})(this);
