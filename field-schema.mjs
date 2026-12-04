export const options={
  flood:{title:'Flood observation',fields:[
    ['impact','Observed impact',{water:'Standing water',road:'Road or crossing blocked',buildings:'Buildings affected',none:'No visible impact',unknown:'Unknown'}],
    ['duration','Flood duration',{hours:'Under one day',days:'One day or more',unknown:'Unknown'}],
    ['warning','Warning received',{before:'Before flooding',during:'During or after flooding',none:'None reported',unknown:'Unknown'}]
  ]},
  energy:{title:'Electricity observation',fields:[
    ['supply','Main community power source',{grid:'Grid',solar:'Solar or mini-grid',generator:'Generator',mixed:'Mixed sources',none:'No regular access',unknown:'Unknown'}],
    ['hours','Typical daily service',{none:'No service',low:'Under six hours',medium:'Six to twelve hours',high:'More than twelve hours',unknown:'Unknown'}],
    ['priority','Priority use',{household:'Household lighting and charging',health:'Health facility activity',school:'School activity',enterprise:'Enterprise or farming',unknown:'Unknown'}]
  ]},
  benchmark:{title:'Dataset observation',fields:[
    ['dataset','Dataset or layer',{unosat:'UNOSAT flood layer',grid3:'GRID3 boundaries',other:'Other published dataset'}],
    ['issue','Issue type',{omission:'Feature missing',commission:'Unexpected feature',boundary:'Boundary or alignment problem',date:'Date mismatch',unknown:'Uncertain'}],
    ['confidence','Confidence',{high:'High',medium:'Medium',low:'Low'}]
  ]}
};
