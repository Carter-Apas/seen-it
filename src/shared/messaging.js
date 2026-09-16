export const sendMessage = async (type, values = {}) => {
  const response = await chrome.runtime.sendMessage({ type, ...values });
  if (!response?.ok) {
    throw new Error(
      response?.error ||
        "Extension unavailable. Reload this page and try again.",
    );
  }
  return response.value;
};
