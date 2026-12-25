import { themedStyles } from '@/utils/theme';
import { useEffect, useRef, useState } from 'react';
import { Animated, Platform, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import Colors from '@/constants/Colors';

type Idea = { title: string; text: string };

type Props = {
  onSelectCard: (message: string) => void;
  ideas?: Idea[];
  loading?: boolean;
};

const SkeletonCard = () => {
  const opacity = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.7,
          duration: 800,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.3,
          duration: 800,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  return (
    <Animated.View style={[styles.card, styles.skeletonCard, { opacity }]}>
      <View style={styles.skeletonTitle} />
      <View style={styles.skeletonText} />
    </Animated.View>
  );
};

const MessageIdeas = ({ onSelectCard, ideas, loading }: Props) => {
  const [webRailWidth, setWebRailWidth] = useState(0);
  const itemCount = loading ? 3 : ideas?.length ?? 0;
  const contentWidth = itemCount * 200 + Math.max(0, itemCount - 1) * 16 + 40;
  const webContentFits = webRailWidth >= contentWidth;
  const webContentStyle = [
    styles.scrollContent,
    styles.webScrollContent,
    webContentFits ? styles.webScrollCentered : styles.webScrollStart,
  ];
  const mobileContentStyle = [styles.scrollContent, styles.mobileScrollContent];
  const handleRailLayout = (event: { nativeEvent: { layout: { width: number } } }) => {
    setWebRailWidth(event.nativeEvent.layout.width);
  };

  if (loading) {
    return (
      <View
        onLayout={Platform.OS === 'web' ? handleRailLayout : undefined}
        style={Platform.OS === 'web' ? styles.webRail : styles.mobileRail}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={Platform.OS === 'web' ? styles.webScroll : styles.mobileScroll}
          contentContainerStyle={Platform.OS === 'web' ? webContentStyle : mobileContentStyle}>
          {[0, 1, 2].map((i) => (
            <SkeletonCard key={i} />
          ))}
        </ScrollView>
      </View>
    );
  }

  const items = ideas && ideas.length > 0 ? ideas : [];

  if (items.length === 0) return null;

  return (
    <View
      onLayout={Platform.OS === 'web' ? handleRailLayout : undefined}
      style={Platform.OS === 'web' ? styles.webRail : styles.mobileRail}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={Platform.OS === 'web' ? styles.webScroll : styles.mobileScroll}
        contentContainerStyle={Platform.OS === 'web' ? webContentStyle : mobileContentStyle}>
        {items.map((item, index) => (
          <TouchableOpacity
            key={index}
            accessibilityRole="button"
            accessibilityLabel={`${item.title}${item.text ? `: ${item.text}` : ''}`}
            style={styles.card}
            onPress={() => onSelectCard(`${item.title} ${item.text}`)}>
            <Text style={{ fontSize: 15, fontWeight: '600', color: Colors.text }} numberOfLines={1}>{item.title}</Text>
            <Text style={{ color: Colors.textMuted, fontSize: 13, marginTop: 4 }} numberOfLines={2}>{item.text}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
};

const styles = themedStyles({
  scrollContent: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    gap: 16,
  },
  webRail: {
    width: '100%',
    maxWidth: 860,
    alignSelf: 'center',
    backgroundColor: Colors.background,
  },
  webScroll: {
    backgroundColor: Colors.background,
  },
  mobileRail: {
    width: '100%',
    height: 108,
    flexGrow: 0,
    flexShrink: 0,
  },
  mobileScroll: {
    height: 108,
    flexGrow: 0,
    flexShrink: 0,
  },
  mobileScrollContent: {
    paddingTop: 10,
    paddingBottom: 10,
    alignItems: 'center',
  },
  webScrollContent: {
    flexGrow: 1,
    minWidth: '100%',
  },
  webScrollCentered: {
    justifyContent: 'center',
  },
  webScrollStart: {
    justifyContent: 'flex-start',
  },
  card: {
    backgroundColor: Colors.surfaceRaised,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    width: 200,
  },
  skeletonCard: {
    width: 200,
    height: 60,
  },
  skeletonTitle: {
    width: 120,
    height: 14,
    borderRadius: 4,
    backgroundColor: '#494344',
    opacity: 0.3,
    marginBottom: 8,
  },
  skeletonText: {
    width: 160,
    height: 12,
    borderRadius: 4,
    backgroundColor: '#494344',
    opacity: 0.2,
  },
});

export default MessageIdeas;
