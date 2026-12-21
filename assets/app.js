/* Сметко: връзка между формите и изчисленията. */
(function(){
  'use strict';
  var S = window.Smetko;
  var fmt = new Intl.NumberFormat('bg-BG',{minimumFractionDigits:2,maximumFractionDigits:2});
  function eur(x){return fmt.format(x)+' €';}
  function $(id){return document.getElementById(id);}
  function val(id){var el=$(id); if(!el) return null; return el.type==='checkbox'?el.checked:String(el.value).replace(/\s/g,'').replace(',','.');}
  function radio(name){var el=document.querySelector('input[name="'+name+'"]:checked');return el?el.value:null;}
  function rows(list){return list.map(function(r){return '<tr'+(r[2]?' class="total"':'')+'><td>'+r[0]+'</td><td class="n">'+r[1]+'</td></tr>';}).join('');}
  function bind(form, fn){ if(!form) return; form.addEventListener('input',fn); form.addEventListener('change',fn); form.addEventListener('submit',function(e){e.preventDefault();fn();}); fn(); }
  function draftNote(p){ return p.draft?'<div class="note">'+p.note+'</div>':''; }

  bind($('f-zaplata'), function(){
    var year=+val('year'), mode=radio('mode'), amount=+val('amount'), tzpb=+val('tzpb');
    var r = mode==='net' ? S.netToGross(amount,{year:year,tzpb:tzpb}) : S.grossToNet(amount,{year:year,tzpb:tzpb});
    var head = mode==='net' ? '<div class="big">'+eur(r.gross)+' <small>брутна заплата</small></div>' : '<div class="big">'+eur(r.net)+' <small>нетна заплата („на ръка“)</small></div>';
    $('out').innerHTML = head + '<table>'+rows([
      ['Брутна заплата',eur(r.gross)],
      ['Осигурителен доход'+(r.insurableBase<r.gross?' (таван '+eur(r.params.maxInsurable)+')':''),eur(r.insurableBase)],
      ['Осигуровки за сметка на работника ('+fmt.format(r.employeeRate)+'%)','−'+eur(r.employeeContrib)],
      ['Данъчна основа',eur(r.taxable)],
      ['Данък общ доход (10%)','−'+eur(r.tax)],
      ['Нетна заплата',eur(r.net),1],
      ['Осигуровки за сметка на работодателя ('+fmt.format(r.employerRate)+'%)',eur(r.employerContrib)],
      ['Общ разход за работодателя',eur(r.totalCost),1]
    ])+'</table>' + (r.belowMinWage?'<div class="note">Сумата е под минималната работна заплата за '+year+' г. ('+eur(r.params.minWage)+') при пълно работно време.</div>':'') + draftNote(r.params);
  });

  bind($('f-samo'), function(){
    var year=+val('year'), r=S.selfInsurance(+val('amount'),{year:year,withSickness:val('sick')});
    $('out').innerHTML='<div class="big">'+eur(r.monthly)+' <small>на месец</small></div><table>'+rows([
      ['Осигурителен доход'+(r.adjusted?' (коригиран до допустимите граници)':''),eur(r.base)],
      ['Фонд „Пенсии“ (14,8%)',eur(r.parts.pension)],
      ['Допълнително пенсионно (УПФ, 5%)',eur(r.parts.upf)],
      ['Здравно осигуряване (8%)',eur(r.parts.health)],
      ['Общо заболяване и майчинство (3,5%)',r.parts.sickness?eur(r.parts.sickness):'не е избрано'],
      ['Общо на месец ('+fmt.format(r.rate)+'%)',eur(r.monthly),1],
      ['Общо за година',eur(r.yearly),1]
    ])+'</table>'+'<p class="updated">Допустим осигурителен доход за '+year+' г.: от '+eur(r.params.minSelfInsurable)+' до '+eur(r.params.maxInsurable)+' на месец.</p>'+draftNote(r.params);
  });

  bind($('f-svobodna'), function(){
    var r=S.freelanceTax(+val('amount'),{npr:+val('npr'),contributions:+val('contrib')});
    $('out').innerHTML='<div class="big">'+eur(r.tax)+' <small>годишен данък</small></div><table>'+rows([
      ['Годишен доход',eur(r.income)],
      ['Нормативно признати разходи ('+r.npr+'%)','−'+eur(r.expenses)],
      ['Внесени осигуровки','−'+eur(r.contributions)],
      ['Облагаем доход',eur(r.taxBase)],
      ['Данък (10%)',eur(r.tax),1],
      ['Остават ви след осигуровки и данък',eur(r.net),1],
      ['Ефективна данъчна ставка',fmt.format(r.effectiveRate)+'%']
    ])+'</table>';
  });

  bind($('f-dds'), function(){
    var mode=radio('mode'), r=S.vat(+val('amount'),{rate:+val('rate'),mode:mode});
    $('out').innerHTML='<div class="big">'+eur(mode==='remove'?r.net:r.gross)+' <small>'+(mode==='remove'?'сума без ДДС':'сума с ДДС')+'</small></div><table>'+rows([
      ['Сума без ДДС',eur(r.net)],['ДДС ('+r.rate+'%)',eur(r.vat)],['Сума с ДДС',eur(r.gross),1]])+'</table>';
  });

  bind($('f-kredit'), function(){
    var r=S.loan(+val('amount'),+val('rate'),+val('months'));
    var sched=r.schedule.map(function(s){return '<tr><td>'+s.month+'</td><td class="n">'+fmt.format(s.payment)+'</td><td class="n">'+fmt.format(s.principal)+'</td><td class="n">'+fmt.format(s.interest)+'</td><td class="n">'+fmt.format(s.balance)+'</td></tr>';}).join('');
    $('out').innerHTML='<div class="big">'+eur(r.payment)+' <small>месечна вноска</small></div><table>'+rows([
      ['Обща лихва',eur(r.totalInterest)],['Общо платено',eur(r.totalPaid),1]])+'</table>'+
      '<details><summary>Погасителен план</summary><div class="sched"><table><thead><tr><th>Месец</th><th class="n">Вноска</th><th class="n">Главница</th><th class="n">Лихва</th><th class="n">Остатък</th></tr></thead><tbody>'+sched+'</tbody></table></div></details>';
  });

  var KD = window.SmetkoDeadlines;
  var BG_DATE = new Intl.DateTimeFormat('bg-BG',{weekday:'short',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
  function bgDate(s){return BG_DATE.format(new Date(s+'T00:00:00Z'));}
  var lastList = [];
  bind($('f-kalendar'), function(){
    var profs = Array.prototype.slice.call(document.querySelectorAll('input[name="prof"]:checked')).map(function(x){return x.value;});
    lastList = KD.build(+val('year'), profs);
    var today = new Date().toISOString().slice(0,10);
    $('out').innerHTML = lastList.length ? '<table><thead><tr><th>Краен срок</th><th>Какво</th></tr></thead><tbody>' + lastList.map(function(e){
      return '<tr'+(e.due<today?' style="opacity:.55"':'')+'><td style="white-space:nowrap">'+bgDate(e.due)+(e.shifted?'<br><small>(законово '+bgDate(e.legal)+', неработен ден)</small>':'')+'</td><td><b>'+e.title+'</b><br><small>'+e.detail+'</small></td></tr>';
    }).join('') + '</tbody></table>' : '<p>Изберете поне едно описание по-горе.</p>';
    $('ics').disabled = !lastList.length;
  });
  if ($('ics')) $('ics').addEventListener('click', function(){
    var blob = new Blob([KD.toICS(lastList)], {type:'text/calendar;charset=utf-8'});
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'danachni-srokove-'+val('year')+'.ics';
    document.body.appendChild(a); a.click(); setTimeout(function(){URL.revokeObjectURL(a.href); a.remove();}, 500);
  });
})();
