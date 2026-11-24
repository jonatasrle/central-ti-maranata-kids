/** Cria a infraestrutura inicial na conta dedicada, sem apagar recursos existentes. */
function prepareCentralInfrastructure() {
  const expectedAccount = "ti.mkidscg@gmail.com";
  // A raiz do Meu Drive identifica a conta sem solicitar userinfo.email adicional.
  const driveOwner = DriveApp.getRootFolder().getOwner();
  if (!driveOwner || driveOwner.getEmail().toLowerCase() !== expectedAccount)
    throw new Error("Execute na conta dedicada " + expectedAccount + ".");
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const settings = props();
    let rootId = settings.getProperty("CENTRAL_ROOT_FOLDER_ID");
    if (!rootId) {
      rootId = DriveApp.createFolder("Central T.I. · Maranata Kids Campo Grande").getId();
      settings.setProperty("CENTRAL_ROOT_FOLDER_ID", rootId);
    }
    const root = DriveApp.getFolderById(rootId);
    if (!settings.getProperty("SPREADSHEET_ID")) {
      const book = SpreadsheetApp.create("Central T.I. · Base operacional");
      settings.setProperty("SPREADSHEET_ID", book.getId());
      book.setSpreadsheetTimeZone("America/Sao_Paulo");
      book.setSpreadsheetLocale("pt_BR");
      DriveApp.getFileById(book.getId()).moveTo(root);
    }
    [
      ["ATTACHMENTS_FOLDER_ID", "Anexos da Central"],
      ["BACKUP_FOLDER_ID", "Backups"],
    ].forEach(([property, name]) => {
      if (!settings.getProperty(property))
        settings.setProperty(property, root.createFolder(name).getId());
    });
    if (!settings.getProperty("APP_URL"))
      settings.setProperty("APP_URL", "https://central-ti-maranata-kids.vercel.app");
    console.log("Infraestrutura preparada. Recursos privados; nenhum acesso foi compartilhado.");
    console.log("Pasta: " + root.getUrl());
    console.log("Planilha: " + SpreadsheetApp.openById(settings.getProperty("SPREADSHEET_ID")).getUrl());
    console.log("Configure os acessos e execute initializeCentral para criar as tabelas e os acionadores.");
  } finally {
    lock.releaseLock();
  }
}

/** Execute somente durante a conexão inicial; preserva o segredo já configurado. */
function prepareCentralConnection() {
  const settings = props();
  if (!settings.getProperty("CENTRAL_SCRIPT_SECRET"))
    settings.setProperty("CENTRAL_SCRIPT_SECRET", (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ""));
  console.log("Segredo de conexão disponível nas propriedades do script. Nenhuma senha de integrante foi criada.");
}
