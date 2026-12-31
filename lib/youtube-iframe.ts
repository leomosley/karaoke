declare global {
  interface Window {
    onYouTubeIframeAPIReady?: () => void;
  }
}

let pendingApi: Promise<typeof YT> | undefined;

export const loadYouTubeApi = (): Promise<typeof YT> => {
  pendingApi ??= new Promise((resolve, reject) => {
    window.onYouTubeIframeAPIReady = () => resolve(window.YT);
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.onerror = () => {
      pendingApi = undefined;
      reject(new Error("YouTube player failed to load"));
    };
    document.head.append(script);
  });
  return pendingApi;
};
