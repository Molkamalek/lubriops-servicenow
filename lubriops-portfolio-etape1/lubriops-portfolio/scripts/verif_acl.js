// ===== Vérification des ACL LubriOps (lecture seule) =====
// À exécuter dans System Definition > Scripts - Background, scope "global",
// avec l'élévation security_admin. Le script ne modifie aucune donnée.
var P = 'x_2331848_lubriops';
var T = {
  da:  P + '_demande_d_achat',
  art: P + '_article',
  rq:  P + '_reclamation_qualite'
};
function R(s) { return P + '.' + s; }
var out = [];

// 1. Charger toutes les ACL de l'application
var acls = [];
var gr = new GlideRecord('sys_security_acl');
gr.addQuery('name', 'STARTSWITH', P + '_');
gr.orderBy('name');
gr.query();
while (gr.next()) {
  var roles = [];
  var r = new GlideRecord('sys_security_acl_role');
  r.addQuery('sys_security_acl', gr.getUniqueValue());
  r.query();
  while (r.next()) roles.push(r.getDisplayValue('sys_user_role'));
  acls.push({
    active: gr.getValue('active') == '1',
    op: gr.getDisplayValue('operation'),
    name: gr.getValue('name'),
    roles: roles,
    cond: gr.getValue('condition') || ''
  });
}

// 2. Configuration attendue : [libellé, nom, mode, opération, rôle, mots-clés de condition]
var E = [
  ['DA  read      demandeur (ses demandes)',        T.da, 'eq', 'read',   'demandeur', ['opened_by']],
  ['DA  read      acheteur',                        T.da, 'eq', 'read',   'acheteur',  []],
  ['DA  create    demandeur',                       T.da, 'eq', 'create', 'demandeur', []],
  ['DA  write     acheteur',                        T.da, 'eq', 'write',  'acheteur',  []],
  ['DA  write     demandeur (ses demandes ouvertes)', T.da, 'eq', 'write', 'demandeur', ['opened_by', 'state']],
  ['DA  delete    admin',                           T.da, 'eq', 'delete', 'admin',     []],
  ['DA  champ N° PO SAP        write admin',        T.da + '.', 'like:po_sap', 'write', 'admin', []],
  ['DA  champ short_description write acheteur',    T.da + '.short_description', 'eq', 'write', 'acheteur', []],
  ['DA  champ short_description write demandeur',   T.da + '.short_description', 'eq', 'write', 'demandeur', ['opened_by', 'state']],
  ['DA  champ description       write acheteur',    T.da + '.description', 'eq', 'write', 'acheteur', []],
  ['DA  champ description       write demandeur',   T.da + '.description', 'eq', 'write', 'demandeur', ['opened_by', 'state']],

  ['ART read      demandeur',                       T.art, 'eq', 'read',   'demandeur', []],
  ['ART create    acheteur',                        T.art, 'eq', 'create', 'acheteur',  []],
  ['ART write     acheteur',                        T.art, 'eq', 'write',  'acheteur',  []],
  ['ART delete    acheteur',                        T.art, 'eq', 'delete', 'acheteur',  []],

  ['RQ  read      qualite',                         T.rq, 'eq', 'read',   'qualite',   []],
  ['RQ  read      demandeur (ses réclamations)',    T.rq, 'eq', 'read',   'demandeur', ['opened_by']],
  ['RQ  create    demandeur',                       T.rq, 'eq', 'create', 'demandeur', []],
  ['RQ  write     qualite',                         T.rq, 'eq', 'write',  'qualite',   []],
  ['RQ  write     demandeur (ses réclam. ouvertes)', T.rq, 'eq', 'write', 'demandeur', ['opened_by', 'state']],
  ['RQ  delete    admin',                           T.rq, 'eq', 'delete', 'admin',     []],
  ['RQ  champ short_description write qualite',     T.rq + '.short_description', 'eq', 'write', 'qualite', []],
  ['RQ  champ short_description write demandeur',   T.rq + '.short_description', 'eq', 'write', 'demandeur', ['opened_by', 'state']],
  ['RQ  champ description       write qualite',     T.rq + '.description', 'eq', 'write', 'qualite', []],
  ['RQ  champ description       write demandeur',   T.rq + '.description', 'eq', 'write', 'demandeur', ['opened_by', 'state']],
  ['RQ  champ action corrective write qualite',     T.rq + '.', 'like:action', 'write', 'qualite', []]
];

function nameOk(a, e) {
  if (e[2] == 'eq') return a.name == e[1];
  var sub = e[2].split(':')[1];
  return a.name.indexOf(e[1]) == 0 && a.name.indexOf(sub) > -1;
}

var ok = 0, ko = 0, warn = 0;
out.push('==================== ACL ATTENDUES ====================');
for (var i = 0; i < E.length; i++) {
  var e = E[i], found = null, inactive = null;
  for (var j = 0; j < acls.length; j++) {
    var a = acls[j];
    if (a.op == e[3] && nameOk(a, e) && a.roles.indexOf(R(e[4])) > -1) {
      if (a.active) { found = a; break; } else { inactive = a; }
    }
  }
  if (!found) {
    ko++;
    out.push('❌ ' + e[0] + (inactive ? '  → existe mais INACTIVE' : '  → MANQUANTE'));
    continue;
  }
  var missing = [];
  for (var k = 0; k < e[5].length; k++) {
    if (found.cond.indexOf(e[5][k]) == -1) missing.push(e[5][k]);
  }
  if (missing.length) {
    warn++;
    out.push('⚠️ ' + e[0] + '  → condition incomplète, manque : ' + missing.join(', '));
  } else if (e[5].length == 0 && found.cond) {
    warn++;
    out.push('⚠️ ' + e[0] + '  → a une condition alors qu\'elle ne devrait pas : ' + found.cond);
  } else {
    ok++;
    out.push('✅ ' + e[0]);
  }
}

// 3. Les ACL "user" doivent être inactives
out.push('');
out.push('============ ACL "user" (doivent être inactives) ============');
var userActive = 0;
for (var u = 0; u < acls.length; u++) {
  if (acls[u].active && acls[u].roles.indexOf(R('user')) > -1) {
    userActive++;
    out.push('❌ ACTIVE : ' + acls[u].op + ' | ' + acls[u].name);
  }
}
if (userActive == 0) out.push('✅ Aucune ACL "user" active');

// 4. Hiérarchie des rôles
out.push('');
out.push('==================== HIÉRARCHIE DES RÔLES ====================');
function contains(parent, child) {
  var c = new GlideRecord('sys_user_role_contains');
  c.addQuery('role.name', R(parent));
  c.addQuery('contains.name', R(child));
  c.query();
  return c.hasNext();
}
var H = [['acheteur', 'demandeur'], ['qualite', 'demandeur'], ['admin', 'acheteur'], ['admin', 'qualite']];
for (var h = 0; h < H.length; h++) {
  out.push((contains(H[h][0], H[h][1]) ? '✅ ' : '❌ ') + H[h][0] + ' contient ' + H[h][1]);
}

// 5. Résumé
out.push('');
out.push('==================== RÉSUMÉ ====================');
out.push('✅ Conformes : ' + ok + '   ⚠️ À vérifier : ' + warn + '   ❌ Problèmes : ' + ko);
out.push('Total ACL LubriOps dans l\'instance : ' + acls.length);
gs.info('\n' + out.join('\n'));
