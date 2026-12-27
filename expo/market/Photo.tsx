import { useState } from "react";
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Image } from "expo-image";
import { Icon } from "./ui";
import { PhotoButton } from "./PhotoViewer";
import type { Listing } from "./listings";
import { adThumbnail, listingPhotos } from "./gallery";

const vehiclePhotos: Record<string, number> = {
  "/images/car.webp": require("../assets/car.webp"),
  "/images/seltos.webp": require("../assets/seltos.webp"),
  "/images/xuv.webp": require("../assets/xuv.webp"),
  "/images/nexon.webp": require("../assets/nexon.webp"),
  "/images/fronx.webp": require("../assets/fronx.webp"),
  "/images/city.webp": require("../assets/city.webp"),
  "/images/bike.webp": require("../assets/bike.webp"),
  "/images/activa.webp": require("../assets/activa.webp"),
  "/images/apache.webp": require("../assets/apache.webp"),
  "/images/pulsar.webp": require("../assets/pulsar.webp"),
  "/images/r15.webp": require("../assets/r15.webp"),
  "/images/ather.webp": require("../assets/ather.webp"),
};

const mediaOrigin = (process.env.EXPO_PUBLIC_LOVABLE_API_URL || "").replace(/\/+$/, "");

export function Photo({ uri, item, style, fallback, hero, thumbnail }: {
  uri?: string; item: Listing; style: StyleProp<ViewStyle>; fallback?: () => void; hero?: boolean; thumbnail?: boolean;
}) {
  const [failed, setFailed] = useState<string>();
  const [failedThumbnail, setFailedThumbnail] = useState<string>();
  const source = uri && (vehiclePhotos[uri] || (/^https:\/\//i.test(uri) ? uri :
    mediaOrigin && /^\/(api\/public\/media\/listing-images|images)\//.test(uri) ? mediaOrigin + uri : null));
  const frame = [s.photo, style];
  if (!source || failed === uri) {
    const icon = <Icon name={item.type === "room" ? "home" : item.type === "offer" ? "local_offer" : "shopping_bag"} color="#6F89BC" size={36} />;
    return fallback ? <Pressable accessibilityRole="button" accessibilityLabel={"View " + item.title} style={frame} onPress={fallback}>
      {icon}
    </Pressable> : <View style={frame}>{icon}</View>;
  }
  const gallery = item.type === "room" ? [] : listingPhotos(item.image);
  const sources = gallery.length > 1 ? gallery.map(path => path.startsWith("/") ? mediaOrigin + path : path) : undefined;
  const preview = thumbnail && item.type !== "room" && uri && failedThumbnail !== uri
    ? adThumbnail(uri, mediaOrigin, process.env.EXPO_PUBLIC_THUMBNAIL_ORIGIN) : undefined;
  return <PhotoButton source={source} sources={sources} style={frame} title={item.title} badge={hero ? "hero" : "corner"}>
    <Image style={StyleSheet.absoluteFill} source={preview ?? source} contentFit="cover" recyclingKey={uri}
      enforceEarlyResizing={thumbnail}
      onError={() => preview ? setFailedThumbnail(uri) : setFailed(uri)} />
  </PhotoButton>;
}

const s = StyleSheet.create({
  photo: { backgroundColor: "#E7EEFA", justifyContent: "center", alignItems: "center", overflow: "hidden" },
});
