import { Text, View, StyleSheet, ActivityIndicator, Pressable } from "react-native";
import { API_URL } from "../config";
import { useEffect,useState } from "react";
import { useHealth } from "../hooks/useHealth";

export default function Index() {

  const { data, error, loading, refresh } = useHealth();

  return (
    <View style={styles.container}>
      {loading && <ActivityIndicator />}
      {data && <Text>{data.message}</Text>}
      {error && <Text style={styles.error}>{error}</Text>}

      <Pressable onPress={refresh} disabled={loading} style={styles.button}>
        <Text>Retry</Text>
      </Pressable>
    </View>
  );

}
const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  error: {
    color: "red",
  },
  button:{
    padding: 12, borderWidth: 1, borderRadius: 8
  }
});
