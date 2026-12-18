const api = typeof browser !== "undefined" ? browser : chrome;

api.runtime.onInstalled.addListener(() => {
  api.contextMenus.create({
    id: "capture",
    title: "That's cool → dump a thought",
    contexts: ["selection"],
  });
});

function capture(tabId) {
  api.tabs.sendMessage(tabId, { type: "capture" }).catch(() => {});
}

api.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === "capture" && tab) capture(tab.id);
});

api.commands.onCommand.addListener(async (cmd) => {
  if (cmd !== "capture") return;
  const [tab] = await api.tabs.query({ active: true, currentWindow: true });
  if (tab) capture(tab.id);
});

api.action.onClicked.addListener(() => {
  api.tabs.create({ url: api.runtime.getURL("page.html") });
});
