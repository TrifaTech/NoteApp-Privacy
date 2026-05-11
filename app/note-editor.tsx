import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Keyboard,
  Platform,
  ScrollView,
  Alert,
  View,
  Dimensions,
  Image,
  Modal,
  Pressable,
  Linking,
  type LayoutChangeEvent,
} from 'react-native';
import * as Notifications from 'expo-notifications';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as WebBrowser from 'expo-web-browser';
import * as Sharing from 'expo-sharing';
import { Audio } from 'expo-av';
import { FileAttachment, VoiceNote } from '@/contexts/NotesContext';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useNotes } from '@/contexts/NotesContext';
import { useTheme } from '@/contexts/ThemeContext';
import { Colors } from '@/constants/theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';

export default function NoteEditorScreen() {
  const router = useRouter();
  const { id, mode } = useLocalSearchParams<{ id?: string; mode?: string }>();
  const { notes, addNote, updateNote, getNote, deleteNote } = useNotes();
  const { isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [attachments, setAttachments] = useState<FileAttachment[]>([]);
  const [voiceNotes, setVoiceNotes] = useState<VoiceNote[]>([]);
  const [viewingImage, setViewingImage] = useState<string | null>(null);
  const [recording, setRecording] = useState<Audio.Recording | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [pendingRecording, setPendingRecording] = useState<{ uri: string; duration: number } | null>(null);
  const [playingVoiceNote, setPlayingVoiceNote] = useState<string | null>(null);
  const [sound, setSound] = useState<Audio.Sound | null>(null);
  const [playbackPosition, setPlaybackPosition] = useState(0);
  const [playbackDuration, setPlaybackDuration] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [progressBarWidths, setProgressBarWidths] = useState<{ [key: string]: number }>({});
  const [showFontMenu, setShowFontMenu] = useState(false);
  // Applied font preferences (what's currently displayed)
  const [fontSize, setFontSize] = useState(16);
  const [fontStyle, setFontStyle] = useState<'normal' | 'italic'>('normal');
  const [fontWeight, setFontWeight] = useState<'normal' | 'bold'>('normal');
  // Temporary font preferences (what user is selecting, not yet applied)
  const [tempFontSize, setTempFontSize] = useState(16);
  const [tempFontStyle, setTempFontStyle] = useState<'normal' | 'italic'>('normal');
  const [tempFontWeight, setTempFontWeight] = useState<'normal' | 'bold'>('normal');
  const [notificationEnabled, setNotificationEnabled] = useState(false);
  const [focusedField, setFocusedField] = useState<'title' | 'content' | null>(null);
  const scrollViewRef = useRef<ScrollView>(null);
  const contentSectionY = useRef(0);
  const contentInputRef = useRef<TextInput>(null);

  const isEditing = !!id;
  const { height: windowHeight } = Dimensions.get('window');
  const contentInputMinHeight = Math.max(200, windowHeight - 320);

  // Keep content input (and cursor) above keyboard when it opens
  useEffect(() => {
    const sub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      () => {
        setTimeout(() => {
          scrollViewRef.current?.scrollTo({
            y: Math.max(0, contentSectionY.current - 100),
            animated: true,
          });
        }, 100);
      }
    );
    return () => sub.remove();
  }, []);
  const isViewMode = mode === 'view';
  const colors = Colors[isDark ? 'dark' : 'light'];

  useEffect(() => {
    if (id) {
      const note = getNote(id);
      if (note) {
        setTitle(note.title);
        setContent(note.content);
        setAttachments(note.attachments || []);
        setVoiceNotes(note.voiceNotes || []);
        // Load saved font preferences or use defaults
        const savedFontSize = note.viewFontSize || 16;
        const savedFontStyle = note.viewFontStyle || 'normal';
        const savedFontWeight = note.viewFontWeight || 'normal';
        setFontSize(savedFontSize);
        setFontStyle(savedFontStyle);
        setFontWeight(savedFontWeight);
        // Initialize temporary values with saved preferences
        setTempFontSize(savedFontSize);
        setTempFontStyle(savedFontStyle);
        setTempFontWeight(savedFontWeight);
        // Load notification state
        setNotificationEnabled(note.notificationEnabled || false);
        
        // Restore persistent notification if it was enabled
        if (note.notificationEnabled && (!note.persistentNotificationId || id)) {
          // Restore notification after a short delay to ensure note is loaded
          setTimeout(async () => {
            const currentNote = getNote(id);
            if (currentNote?.notificationEnabled) {
              const newNotificationId = await showPersistentNotification(id, currentNote.title);
              if (newNotificationId) {
                updateNote(id, { persistentNotificationId: newNotificationId });
              }
            }
          }, 500);
        }
      }
    } else {
      setAttachments([]);
      setVoiceNotes([]);
      // Reset to defaults for new notes
      setFontSize(16);
      setFontStyle('normal');
      setFontWeight('normal');
      setTempFontSize(16);
      setTempFontStyle('normal');
      setTempFontWeight('normal');
      setNotificationEnabled(false);
    }
  }, [id, getNote]);

  // Configure notification handler and channel
  useEffect(() => {
    // Handle notification taps - open the note when notification is tapped
    const notificationListener = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data;
      if (data?.noteId && data?.type === 'persistent') {
        // Navigate to the note when notification is tapped
        router.push(`/note-editor?id=${data.noteId}&mode=view`);
      }
    });

    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
    });

    return () => {
      notificationListener.remove();
    };
  }, [router]);

  // Set up notification channel and restore notifications on mount
  useEffect(() => {
    // Set up Android notification channel for persistent notifications
    if (Platform.OS === 'android') {
      Notifications.setNotificationChannelAsync('alarm-reminders', {
        name: 'Note Notifications',
        description: 'Persistent notifications for notes',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#FF231F7C',
        sound: null,
        enableVibrate: false,
        showBadge: true,
      });
    }

    // Restore persistent notifications for all notes on app start
    const restoreNotifications = async () => {
      try {
        const notesWithNotifications = notes.filter(note => note.notificationEnabled);
        console.log('Restoring notifications for', notesWithNotifications.length, 'notes');
        for (const note of notesWithNotifications) {
          // Recreate persistent notification if it doesn't exist or was cleared
          const newNotificationId = await showPersistentNotification(note.id, note.title);
          if (newNotificationId && newNotificationId !== note.persistentNotificationId) {
            updateNote(note.id, { persistentNotificationId: newNotificationId });
          }
        }
      } catch (error) {
        console.error('Error restoring notifications:', error);
      }
    };

    // Only restore on initial mount, not on every notes change
    if (notes.length > 0) {
      restoreNotifications();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    return () => {
      // Cleanup: stop recording and sound on unmount
      if (recording) {
        recording.stopAndUnloadAsync().catch((error) => {
          // Ignore errors if recording is already unloaded
          console.log('Recording cleanup:', error.message);
        });
      }
      if (sound) {
        sound.unloadAsync().catch((error) => {
          // Ignore errors if sound is already unloaded
          console.log('Sound cleanup:', error.message);
        });
      }
    };
  }, [recording, sound]);

  const requestNotificationPermissions = async () => {
    try {
      // Check if notifications are available on this platform
      if (Platform.OS === 'web') {
        console.log('Notifications not available on web, allowing toggle for state management');
        return true; // Allow toggle to work even on web
      }

      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;
      if (existingStatus !== 'granted') {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }
      if (finalStatus !== 'granted') {
        Alert.alert('Permission Required', 'Please enable notifications to use this feature.');
        return false;
      }
      return true;
    } catch (error: any) {
      console.error('Error requesting notification permissions:', error);
      if (error.message?.includes('not available')) {
        // On platforms where notifications aren't available, still allow toggle
        return true;
      }
      Alert.alert('Error', 'Failed to request notification permissions.');
      return false;
    }
  };

  const showPersistentNotification = async (noteId: string, noteTitle: string) => {
    try {
      // Check if notifications are available on this platform
      if (Platform.OS === 'web') {
        console.log('Notifications not available on web platform');
        // Return a mock ID for web to allow the toggle to work
        return `persistent_${noteId}_${Date.now()}`;
      }

      const hasPermission = await requestNotificationPermissions();
      if (!hasPermission) return null;

      // Cancel existing persistent notification if any
      const note = getNote(noteId);
      if (note?.persistentNotificationId) {
        try {
          await Notifications.cancelScheduledNotificationAsync(note.persistentNotificationId);
          await Notifications.dismissNotificationAsync(note.persistentNotificationId);
        } catch (e) {
          // Notification might not exist, continue
        }
      }

      // Create a persistent notification that stays in the notification panel
      // Use a unique identifier for the notification
      const notificationId = `persistent_${noteId}`;
      const displayTitle = noteTitle || 'Untitled Note';
      
      // Show immediately (null / channel trigger) and keep a far-future DATE entry for resilience.
      // presentNotificationAsync was removed in expo-notifications; scheduleNotificationAsync is the supported API.
      try {
        const persistentContent: Notifications.NotificationContentInput = {
          title: displayTitle,
          body: 'Tap to open note',
          data: { noteId, type: 'persistent' },
          sound: false,
          ...(Platform.OS === 'android' && {
            priority: Notifications.AndroidNotificationPriority.MAX,
            sticky: true,
            autoDismiss: false,
          }),
        };

        await Notifications.scheduleNotificationAsync({
          identifier: notificationId,
          content: persistentContent,
          trigger: Platform.OS === 'android' ? { channelId: 'alarm-reminders' } : null,
        });
        console.log('Persistent notification scheduled (immediate) with title:', displayTitle);

        const farFutureDate = new Date();
        farFutureDate.setFullYear(2099, 11, 31);

        await Notifications.scheduleNotificationAsync({
          identifier: notificationId,
          content: persistentContent,
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: farFutureDate,
            ...(Platform.OS === 'android' && { channelId: 'alarm-reminders' }),
          },
        });
      } catch (presentError: any) {
        console.error('Error presenting notification:', presentError);
        if (presentError.message?.includes('not available')) {
          console.log('Immediate notification not available, trying DATE schedule only');
          const farFutureDate = new Date();
          farFutureDate.setFullYear(2099, 11, 31);

          await Notifications.scheduleNotificationAsync({
            identifier: notificationId,
            content: {
              title: displayTitle,
              body: 'Tap to open note',
              data: { noteId, type: 'persistent' },
              sound: false,
              ...(Platform.OS === 'android' && {
                priority: Notifications.AndroidNotificationPriority.MAX,
                sticky: true,
                autoDismiss: false,
              }),
            },
            trigger: {
              type: Notifications.SchedulableTriggerInputTypes.DATE,
              date: farFutureDate,
              ...(Platform.OS === 'android' && { channelId: 'alarm-reminders' }),
            },
          });
        } else {
          throw presentError;
        }
      }

      return notificationId;
    } catch (error: any) {
      console.error('Error showing persistent notification:', error);
      // Return a mock ID so the toggle state can still be saved
      if (error.message?.includes('not available')) {
        return `persistent_${noteId}_${Date.now()}`;
      }
      return null;
    }
  };

  const hidePersistentNotification = async (notificationId: string) => {
    try {
      if (!notificationId) return;
      
      // Check if notifications are available on this platform
      if (Platform.OS === 'web') {
        return;
      }

      // Cancel the scheduled notification
      try {
        await Notifications.cancelScheduledNotificationAsync(notificationId);
      } catch (e) {
        // Notification might not exist, that's okay
      }
      
      // Also try to dismiss if it's currently showing
      try {
        await Notifications.dismissNotificationAsync(notificationId);
      } catch (e) {
        // Ignore if notification is not currently showing
      }
    } catch (error) {
      console.error('Error hiding persistent notification:', error);
    }
  };

  const scheduleNotification = async (noteId: string, noteTitle: string, alarmTimestamp: number, customSound?: string | null) => {
    const hasPermission = await requestNotificationPermissions();
    if (!hasPermission) return null;

    try {
      // Cancel existing notification if any
      const note = getNote(noteId);
      if (note?.notificationId) {
        await Notifications.cancelScheduledNotificationAsync(note.notificationId);
      }

      // Prepare sound configuration
      let soundConfig: string | boolean = true; // Default sound
      if (customSound) {
        // For custom sounds, we need to use the file URI
        // Note: On Android, custom sounds need to be in res/raw or assets
        // For now, we'll use the default sound if custom sound is not supported
        soundConfig = customSound;
      }

      const notificationId = await Notifications.scheduleNotificationAsync({
        content: {
          title: '📝 Note Reminder',
          body: noteTitle || 'You have a note reminder',
          data: { noteId },
          sound: soundConfig,
          ...(Platform.OS === 'android' && {
            priority: Notifications.AndroidNotificationPriority.HIGH,
            vibrate: [0, 250, 250, 250],
          }),
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: new Date(alarmTimestamp),
          ...(Platform.OS === 'android' && { channelId: 'alarm-reminders' }),
        },
      });

      return notificationId;
    } catch (error) {
      console.error('Error scheduling notification:', error);
      // If custom sound fails, try with default sound
      if (customSound) {
        try {
          const notificationId = await Notifications.scheduleNotificationAsync({
            content: {
              title: '📝 Note Reminder',
              body: noteTitle || 'You have a note reminder',
              data: { noteId },
              sound: true,
              ...(Platform.OS === 'android' && {
                priority: Notifications.AndroidNotificationPriority.HIGH,
                vibrate: [0, 250, 250, 250],
              }),
            },
            trigger: {
              type: Notifications.SchedulableTriggerInputTypes.DATE,
              date: new Date(alarmTimestamp),
              ...(Platform.OS === 'android' && { channelId: 'alarm-reminders' }),
            },
          });
          Alert.alert('Notice', 'Custom sound not supported, using default sound.');
          return notificationId;
        } catch (retryError) {
          console.error('Error scheduling notification with default sound:', retryError);
        }
      }
      Alert.alert('Error', 'Failed to schedule notification.');
      return null;
    }
  };

  const cancelNotification = async (notificationId: string) => {
    try {
      await Notifications.cancelScheduledNotificationAsync(notificationId);
    } catch (error) {
      console.error('Error canceling notification:', error);
    }
  };

  const handleSave = async () => {
    // Stop any active recording before saving
    if (recording) {
      try {
        await stopRecording();
      } catch (error) {
        console.error('Error stopping recording:', error);
      }
    }

    // Prepare final voice notes list (include pending recording if exists)
    let finalVoiceNotes = [...voiceNotes];
    if (pendingRecording) {
      const newVoiceNote: VoiceNote = {
        id: Date.now().toString(),
        uri: pendingRecording.uri,
        duration: pendingRecording.duration,
        createdAt: Date.now(),
      };
      finalVoiceNotes = [...finalVoiceNotes, newVoiceNote];
    }

    if (!title.trim() && !content.trim() && attachments.length === 0 && finalVoiceNotes.length === 0) {
      Alert.alert('Empty Note', 'Please add some content before saving.');
      return;
    }

    // Prepare note data
    const noteData: any = {
      title: title.trim(),
      content: content.trim(),
      attachments,
      voiceNotes: finalVoiceNotes,
    };

    if (isEditing && id) {
      // Handle notification for existing note
      const existingNote = getNote(id);
      
      if (notificationEnabled) {
        // Show persistent notification
        const persistentNotificationId = await showPersistentNotification(
          id,
          title.trim() || 'Untitled Note'
        );
        if (persistentNotificationId) {
          noteData.notificationEnabled = true;
          noteData.persistentNotificationId = persistentNotificationId;
        }
      } else {
        // Hide persistent notification if disabled
        if (existingNote?.persistentNotificationId) {
          await hidePersistentNotification(existingNote.persistentNotificationId);
          noteData.notificationEnabled = false;
          noteData.persistentNotificationId = undefined;
        }
      }
      
      updateNote(id, noteData);
    } else {
      // For new notes, add first, then handle notification
      addNote(noteData);
      
      // Handle notification after note is created
      if (notificationEnabled) {
        setTimeout(async () => {
          const latestNote = notes.length > 0 ? notes[0] : null;
          if (latestNote && latestNote.title === title.trim()) {
            const persistentNotificationId = await showPersistentNotification(
              latestNote.id,
              title.trim() || 'Untitled Note'
            );
            if (persistentNotificationId) {
              updateNote(latestNote.id, {
                notificationEnabled: true,
                persistentNotificationId: persistentNotificationId,
              });
            }
          }
        }, 200);
      }
    }
    
    // Clear pending recording
    setPendingRecording(null);
    router.back();
  };

  const startRecording = async () => {
    try {
      // Clear any pending recording when starting a new one
      if (pendingRecording) {
        discardPendingRecording();
      }

      // Request permissions
      const permission = await Audio.requestPermissionsAsync();
      if (permission.status !== 'granted') {
        Alert.alert('Permission Required', 'Please grant microphone permission to record voice notes.');
        return;
      }

      // Set audio mode
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });

      // Start recording
      const { recording: newRecording } = await Audio.Recording.createAsync(
        Audio.RecordingOptionsPresets.HIGH_QUALITY
      );
      
      setRecording(newRecording);
      setIsRecording(true);
      setRecordingDuration(0);

      // Update duration every second
      const interval = setInterval(() => {
        setRecordingDuration((prev) => prev + 1);
      }, 1000);

      // Store interval to clear later
      (newRecording as any).interval = interval;
    } catch (error) {
      console.error('Failed to start recording:', error);
      Alert.alert('Error', 'Failed to start recording');
    }
  };

  const stopRecording = async () => {
    if (!recording) return;

    try {
      setIsRecording(false);
      
      // Clear interval
      if ((recording as any).interval) {
        clearInterval((recording as any).interval);
      }

      await recording.stopAndUnloadAsync();
      const uri = recording.getURI();
      
      if (uri) {
        // Store as pending recording instead of automatically saving
        setPendingRecording({
          uri,
          duration: recordingDuration,
        });
      }

      setRecording(null);
      // Keep duration for display until saved
    } catch (error) {
      console.error('Failed to stop recording:', error);
      Alert.alert('Error', 'Failed to stop recording');
      setIsRecording(false);
      setRecording(null);
      setRecordingDuration(0);
    }
  };

  const savePendingRecording = () => {
    if (!pendingRecording) return;

    const newVoiceNote: VoiceNote = {
      id: Date.now().toString(),
      uri: pendingRecording.uri,
      duration: pendingRecording.duration,
      createdAt: Date.now(),
    };
    setVoiceNotes((prev) => [...prev, newVoiceNote]);
    setPendingRecording(null);
    setRecordingDuration(0);
  };

  const discardPendingRecording = () => {
    setPendingRecording(null);
    setRecordingDuration(0);
  };

  const playVoiceNote = async (voiceNote: VoiceNote) => {
    try {
      // If clicking the same voice note that's playing, pause/resume it
      if (playingVoiceNote === voiceNote.id && sound) {
        const status = await sound.getStatusAsync();
        if (status.isLoaded) {
          if (status.isPlaying) {
            // Pause
            await sound.pauseAsync();
            setIsPaused(true);
          } else {
            // Resume
            await sound.playAsync();
            setIsPaused(false);
          }
        }
        return;
      }

      // Stop any currently playing sound
      if (sound) {
        await sound.unloadAsync();
        setSound(null);
        setPlayingVoiceNote(null);
        setPlaybackPosition(0);
        setPlaybackDuration(0);
        setIsPaused(false);
      }

      // Load and play the new sound
      const { sound: newSound } = await Audio.Sound.createAsync(
        { uri: voiceNote.uri },
        { shouldPlay: true }
      );

      setSound(newSound);
      setPlayingVoiceNote(voiceNote.id);
      setPlaybackPosition(0);
      setIsPaused(false);

      // Get duration
      const status = await newSound.getStatusAsync();
      if (status.isLoaded) {
        setPlaybackDuration(status.durationMillis ? status.durationMillis / 1000 : voiceNote.duration || 0);
      }

      // Track playback progress
      newSound.setOnPlaybackStatusUpdate((status) => {
        if (status.isLoaded) {
          if (status.positionMillis !== undefined && status.durationMillis !== undefined) {
            setPlaybackPosition(status.positionMillis / 1000);
            setPlaybackDuration(status.durationMillis / 1000);
          }
          if (status.isPlaying !== undefined) {
            setIsPaused(!status.isPlaying);
          }
          if (status.didJustFinish) {
            setPlayingVoiceNote(null);
            setSound(null);
            setPlaybackPosition(0);
            setPlaybackDuration(0);
            setIsPaused(false);
          }
        }
      });
    } catch (error) {
      console.error('Failed to play voice note:', error);
      Alert.alert('Error', 'Failed to play voice note');
    }
  };

  const stopPlaying = async () => {
    if (sound) {
      await sound.unloadAsync();
      setSound(null);
      setPlayingVoiceNote(null);
      setPlaybackPosition(0);
      setPlaybackDuration(0);
      setIsPaused(false);
    }
  };

  const seekToPosition = async (positionInSeconds: number) => {
    if (sound && playbackDuration > 0) {
      try {
        const positionMillis = Math.max(0, Math.min(positionInSeconds, playbackDuration)) * 1000;
        await sound.setPositionAsync(positionMillis);
        setPlaybackPosition(positionInSeconds);
      } catch (error) {
        console.error('Failed to seek:', error);
      }
    }
  };

  const handleProgressBarPress = (voiceNoteId: string, width: number) => {
    return (event: any) => {
      if (playingVoiceNote === voiceNoteId && width > 0 && playbackDuration > 0) {
        const touchEvent = event.nativeEvent;
        // Pressable's onPress provides locationX relative to the component
        const locationX = touchEvent.locationX || 0;
        if (width > 0) {
          const percentage = Math.max(0, Math.min(1, locationX / width));
          const newPosition = percentage * playbackDuration;
          seekToPosition(newPosition);
        }
      }
    };
  };

  const deleteVoiceNote = (voiceNoteId: string) => {
    setVoiceNotes((prev) => prev.filter((vn) => vn.id !== voiceNoteId));
  };

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const pickDocument = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['image/*', 'application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
        copyToCacheDirectory: true,
        multiple: true,
      });

      if (!result.canceled && result.assets) {
        const newAttachments: FileAttachment[] = result.assets.map((asset) => ({
          id: Date.now().toString() + Math.random().toString(),
          name: asset.name || 'Unknown',
          uri: asset.uri,
          type: asset.mimeType || 'application/octet-stream',
          size: asset.size,
        }));
        setAttachments((prev) => [...prev, ...newAttachments]);
      }
    } catch (error) {
      console.error('Error picking document:', error);
      Alert.alert('Error', 'Failed to pick document');
    }
  };


  const removeAttachment = (attachmentId: string) => {
    setAttachments((prev) => prev.filter((att) => att.id !== attachmentId));
  };

  const handleViewFile = async (attachment: FileAttachment) => {
    console.log('Viewing file:', attachment.name, attachment.type, attachment.uri);
    
    if (attachment.type.startsWith('image/')) {
      // Show image in modal
      console.log('Opening image in modal');
      setViewingImage(attachment.uri);
    } else {
      // Open PDFs and documents using Linking
      try {
        const canOpen = await Linking.canOpenURL(attachment.uri);
        
        if (canOpen) {
          await Linking.openURL(attachment.uri);
        } else {
          // Fallback to sharing
          if (await Sharing.isAvailableAsync()) {
            await Sharing.shareAsync(attachment.uri, {
              mimeType: attachment.type,
              dialogTitle: `Open ${attachment.name}`,
            });
          } else {
            Alert.alert(
              'Cannot Open File',
              `Unable to open ${attachment.name}. Please use a file manager app to view this file.`,
              [{ text: 'OK' }]
            );
          }
        }
      } catch (error) {
        console.error('Error opening file:', error);
        Alert.alert('Error', `Failed to open ${attachment.name}. ${error}`);
      }
    }
  };

  const getFileIcon = (type: string) => {
    if (type.startsWith('image/')) return 'image-outline';
    if (type === 'application/pdf') return 'document-text-outline';
    if (type.includes('word') || type.includes('document')) return 'document-outline';
    if (type.includes('excel') || type.includes('spreadsheet')) return 'grid-outline';
    return 'document-outline';
  };

  const handleDelete = () => {
    if (!id) return;

    Alert.alert(
      'Delete Note',
      'Are you sure you want to delete this note?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            deleteNote(id);
            router.back();
          },
        },
      ]
    );
  };

  const ContentWrapper = isViewMode ? View : KeyboardAvoidingView;
  const wrapperProps = isViewMode
    ? { style: styles.keyboardView }
    : {
        behavior: 'padding' as const,
        style: styles.keyboardView,
        keyboardVerticalOffset: Platform.OS === 'ios' ? 0 : Math.max(insets.top, 20),
      };

  return (
    <ThemedView style={styles.container}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <ContentWrapper {...wrapperProps}>
        <View style={[styles.header, { borderBottomColor: isDark ? '#333' : '#E0E0E0', paddingTop: Math.max(insets.top, 60) }]}>
          <View style={styles.headerLeft}>
            <TouchableOpacity
              onPress={() => router.back()}
              style={styles.backButton}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <Ionicons name="arrow-back" size={24} color={colors.text} />
            </TouchableOpacity>
            {isViewMode && notificationEnabled && (
              <Ionicons 
                name="notifications" 
                size={22} 
                color={colors.tint} 
                style={styles.headerNotificationIcon}
              />
            )}
          </View>
          <ThemedText type="subtitle" style={styles.headerTitle}>
            {isViewMode ? 'View Note' : isEditing ? 'Edit Note' : 'New Note'}
          </ThemedText>
          <View style={styles.headerActions}>
            {!isViewMode && (
              <>
                <TouchableOpacity
                  onPress={pickDocument}
                  style={styles.headerIconButton}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  activeOpacity={0.7}>
                  <Ionicons name="attach-outline" size={22} color={colors.tint} />
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={isRecording ? stopRecording : startRecording}
                  style={[
                    styles.headerIconButton,
                    isRecording && { backgroundColor: 'rgba(255,59,48,0.2)' },
                  ]}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  activeOpacity={0.7}>
                  <Ionicons
                    name={isRecording ? 'stop-circle' : 'mic'}
                    size={22}
                    color={isRecording ? '#FF3B30' : colors.tint}
                  />
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={async () => {
                    const newState = !notificationEnabled;
                    setNotificationEnabled(newState);
                    if (newState && Platform.OS !== 'web') {
                      try {
                        const hasPermission = await requestNotificationPermissions();
                        if (!hasPermission) {
                          setNotificationEnabled(false);
                          return;
                        }
                      } catch (error) {
                        console.error('Error requesting permissions:', error);
                        setNotificationEnabled(false);
                        return;
                      }
                    }
                    if (isEditing && id) {
                      try {
                        const note = getNote(id);
                        if (newState) {
                          const persistentNotificationId = await showPersistentNotification(
                            id,
                            title.trim() || 'Untitled Note'
                          );
                          if (persistentNotificationId) {
                            updateNote(id, {
                              notificationEnabled: true,
                              persistentNotificationId: persistentNotificationId,
                            });
                          } else {
                            updateNote(id, { notificationEnabled: true });
                          }
                        } else {
                          if (note?.persistentNotificationId) {
                            await hidePersistentNotification(note.persistentNotificationId);
                          }
                          updateNote(id, {
                            notificationEnabled: false,
                            persistentNotificationId: undefined,
                          });
                        }
                      } catch (error) {
                        console.error('Error toggling notification:', error);
                        setNotificationEnabled(!newState);
                        Alert.alert('Error', 'Failed to toggle notification. Please try again.');
                      }
                    }
                  }}
                  style={[
                    styles.headerIconButton,
                    notificationEnabled && { backgroundColor: isDark ? 'rgba(233,30,99,0.25)' : 'rgba(233,30,99,0.15)' },
                  ]}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  activeOpacity={0.7}>
                  <Ionicons
                    name={notificationEnabled ? 'notifications' : 'notifications-outline'}
                    size={22}
                    color={notificationEnabled ? colors.tint : colors.icon}
                  />
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={handleSave}
                  style={[
                    styles.saveButton,
                    { backgroundColor: isDark ? '#E91E63' : colors.tint },
                  ]}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                  <ThemedText style={[styles.saveButtonText, { color: '#FFFFFF' }]}>
                    Save
                  </ThemedText>
                </TouchableOpacity>
              </>
            )}
            {isViewMode && (
              <>
                <TouchableOpacity
                  onPress={() => {
                    // Initialize temporary values with current applied values when opening menu
                    setTempFontSize(fontSize);
                    setTempFontStyle(fontStyle);
                    setTempFontWeight(fontWeight);
                    setShowFontMenu(true);
                  }}
                  style={styles.menuButton}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                  <Ionicons name="ellipsis-horizontal" size={24} color={colors.text} />
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => router.push(`/note-editor?id=${id}`)}
                  style={[
                    styles.saveButton,
                    { backgroundColor: isDark ? '#E91E63' : colors.tint },
                  ]}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                  <ThemedText style={[styles.saveButtonText, { color: '#FFFFFF' }]}>
                    Edit
                  </ThemedText>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>

        {/* Font Settings Modal */}
        <Modal
          visible={showFontMenu}
          transparent={true}
          animationType="slide"
          onRequestClose={() => setShowFontMenu(false)}>
          <Pressable
            style={styles.fontMenuOverlay}
            onPress={() => setShowFontMenu(false)}>
            <Pressable
              style={[
                styles.fontMenuModal,
                { backgroundColor: isDark ? '#2C2C2C' : '#FFFFFF' }
              ]}
              onPress={(e) => e.stopPropagation()}>
              <ThemedText type="defaultSemiBold" style={styles.fontMenuTitle}>
                Font Settings
              </ThemedText>
              
              {/* Font Size Section */}
              <View style={styles.fontSection}>
                <ThemedText type="subtitle" style={styles.fontSectionTitle}>
                  Font Size
                </ThemedText>
                <View style={styles.fontSizeOptions}>
                  {[12, 14, 16, 18, 20, 24].map((size) => (
                    <TouchableOpacity
                      key={size}
                      onPress={() => setTempFontSize(size)}
                      style={[
                        styles.fontSizeOption,
                        tempFontSize === size && {
                          backgroundColor: isDark ? '#E91E63' : '#E91E63',
                        },
                      ]}>
                      <ThemedText
                        style={[
                          styles.fontSizeOptionText,
                          tempFontSize === size && { color: '#FFFFFF' },
                        ]}>
                        {size}
                      </ThemedText>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {/* Font Style Section */}
              <View style={styles.fontSection}>
                <ThemedText type="subtitle" style={styles.fontSectionTitle}>
                  Font Style
                </ThemedText>
                <View style={styles.fontStyleOptions}>
                  <TouchableOpacity
                    onPress={() => {
                      setTempFontStyle('normal');
                      setTempFontWeight('normal');
                    }}
                    style={[
                      styles.fontStyleOption,
                      tempFontStyle === 'normal' && tempFontWeight === 'normal' && {
                        backgroundColor: isDark ? '#E91E63' : '#E91E63',
                      },
                    ]}>
                    <ThemedText
                      style={[
                        styles.fontStyleOptionText,
                        tempFontStyle === 'normal' && tempFontWeight === 'normal' && { color: '#FFFFFF' },
                      ]}>
                      Regular
                    </ThemedText>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => {
                      setTempFontStyle('normal');
                      setTempFontWeight('bold');
                    }}
                    style={[
                      styles.fontStyleOption,
                      tempFontWeight === 'bold' && tempFontStyle === 'normal' && {
                        backgroundColor: isDark ? '#E91E63' : '#E91E63',
                      },
                    ]}>
                    <ThemedText
                      style={[
                        styles.fontStyleOptionText,
                        { fontWeight: 'bold' },
                        tempFontWeight === 'bold' && tempFontStyle === 'normal' && { color: '#FFFFFF' },
                      ]}>
                      Bold
                    </ThemedText>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => {
                      setTempFontStyle('italic');
                      setTempFontWeight('normal');
                    }}
                    style={[
                      styles.fontStyleOption,
                      tempFontStyle === 'italic' && tempFontWeight === 'normal' && {
                        backgroundColor: isDark ? '#E91E63' : '#E91E63',
                      },
                    ]}>
                    <ThemedText
                      style={[
                        styles.fontStyleOptionText,
                        { fontStyle: 'italic' },
                        tempFontStyle === 'italic' && tempFontWeight === 'normal' && { color: '#FFFFFF' },
                      ]}>
                      Italic
                    </ThemedText>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => {
                      setTempFontStyle('italic');
                      setTempFontWeight('bold');
                    }}
                    style={[
                      styles.fontStyleOption,
                      tempFontStyle === 'italic' && tempFontWeight === 'bold' && {
                        backgroundColor: isDark ? '#E91E63' : '#E91E63',
                      },
                    ]}>
                    <ThemedText
                      style={[
                        styles.fontStyleOptionText,
                        { fontStyle: 'italic', fontWeight: 'bold' },
                        tempFontStyle === 'italic' && tempFontWeight === 'bold' && { color: '#FFFFFF' },
                      ]}>
                      Bold Italic
                    </ThemedText>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.fontMenuButtons}>
                <TouchableOpacity
                  onPress={() => {
                    // Reset temporary values to current applied values
                    setTempFontSize(fontSize);
                    setTempFontStyle(fontStyle);
                    setTempFontWeight(fontWeight);
                    setShowFontMenu(false);
                  }}
                  style={[
                    styles.fontMenuCancelButton,
                    { borderColor: isDark ? '#555' : '#E0E0E0' },
                  ]}>
                  <ThemedText style={styles.fontMenuCancelButtonText}>
                    Cancel
                  </ThemedText>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    // Apply the temporary values
                    setFontSize(tempFontSize);
                    setFontStyle(tempFontStyle);
                    setFontWeight(tempFontWeight);
                    // Save to note if in view mode with an id
                    if (id && isViewMode) {
                      updateNote(id, {
                        viewFontSize: tempFontSize,
                        viewFontStyle: tempFontStyle,
                        viewFontWeight: tempFontWeight,
                      });
                    }
                    setShowFontMenu(false);
                  }}
                  style={[
                    styles.fontMenuApplyButton,
                    { backgroundColor: isDark ? '#E91E63' : '#E91E63' },
                  ]}>
                  <ThemedText style={[styles.fontMenuApplyButtonText, { color: '#FFFFFF' }]}>
                    Apply
                  </ThemedText>
                </TouchableOpacity>
              </View>
            </Pressable>
          </Pressable>
        </Modal>


        <View style={styles.scrollContainer}>
          <ScrollView
            ref={scrollViewRef}
            style={styles.scrollView}
            contentContainerStyle={[
              styles.scrollContent,
              { paddingBottom: 24 + Math.max(insets.bottom, 8) },
            ]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={true}>
          {isViewMode ? (
            <>
              <ThemedText type="title" style={styles.titleView}>
                {title || 'Untitled Note'}
              </ThemedText>
              <ThemedText
                style={[
                  styles.contentView,
                  {
                    fontSize: fontSize,
                    lineHeight: fontSize * 1.5,
                    fontStyle: fontStyle,
                    fontWeight: fontWeight === 'bold' ? 'bold' : 'normal',
                  },
                ]}>
                {content || 'No content'}
              </ThemedText>
              {notificationEnabled && (
                <View
                  style={[
                    styles.alarmIndicator,
                    styles.alarmIndicatorView,
                    { backgroundColor: isDark ? '#2A2A2A' : '#F5F5F5' },
                  ]}>
                  <Ionicons name="notifications" size={18} color={colors.tint} />
                  <ThemedText style={styles.alarmText}>
                    Notification icon is visible in status bar
                  </ThemedText>
                </View>
              )}
              {attachments.length > 0 && (
                <View style={styles.attachmentsContainerView}>
                  <ThemedText type="subtitle" style={styles.attachmentsTitle}>
                    Attachments ({attachments.length})
                  </ThemedText>
                  {attachments.map((attachment) => (
                    <TouchableOpacity
                      key={attachment.id}
                      onPress={() => handleViewFile(attachment)}
                      style={[
                        styles.attachmentItem,
                        { backgroundColor: isDark ? '#2A2A2A' : '#F5F5F5' },
                      ]}
                      activeOpacity={0.7}>
                      <Ionicons
                        name={getFileIcon(attachment.type) as any}
                        size={24}
                        color={colors.tint}
                      />
                      <View style={styles.attachmentInfo}>
                        <ThemedText style={styles.attachmentName} numberOfLines={1}>
                          {attachment.name}
                        </ThemedText>
                        {attachment.size && (
                          <ThemedText style={styles.attachmentSize}>
                            {(attachment.size / 1024).toFixed(2)} KB
                          </ThemedText>
                        )}
                      </View>
                      <Ionicons name="eye-outline" size={20} color={colors.icon} />
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </>
          ) : (
            <>
              <LinearGradient
                colors={focusedField === 'title' ? ['#E91E63', '#FF69B4', '#E91E63'] : [isDark ? '#151718' : '#FFFFFF', isDark ? '#151718' : '#FFFFFF', isDark ? '#151718' : '#FFFFFF']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={[styles.gradientBorder, { padding: focusedField === 'title' ? 2 : 0 }]}>
                <TextInput
                  style={[
                    styles.titleInput, 
                    { 
                      color: colors.text,
                      backgroundColor: isDark ? '#151718' : '#FFFFFF',
                    }
                  ]}
                  placeholder="Title"
                  placeholderTextColor={colors.icon}
                  value={title}
                  onChangeText={setTitle}
                  onFocus={() => setFocusedField('title')}
                  onBlur={() => setFocusedField(null)}
                  autoFocus={!isEditing}
                  multiline
                  maxLength={200}
                  underlineColorAndroid="transparent"
                  editable={true}
                />
              </LinearGradient>
              <View
                style={[styles.contentInputWrapper, { minHeight: contentInputMinHeight }]}
                onLayout={(e: LayoutChangeEvent) => {
                  contentSectionY.current = e.nativeEvent.layout.y;
                }}>
                <LinearGradient
                  colors={focusedField === 'content' ? ['#E91E63', '#FF69B4', '#E91E63'] : [isDark ? '#151718' : '#FFFFFF', isDark ? '#151718' : '#FFFFFF', isDark ? '#151718' : '#FFFFFF']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={[styles.gradientBorder, styles.gradientBorderFlex, { padding: focusedField === 'content' ? 2 : 0 }]}>
                  <TextInput
                    ref={contentInputRef}
                    style={[
                      styles.contentInput,
                      styles.contentInputExpand,
                      {
                        color: colors.text,
                        backgroundColor: isDark ? '#151718' : '#FFFFFF',
                      },
                    ]}
                    placeholder="Start writing..."
                    placeholderTextColor={colors.icon}
                    value={content}
                    onChangeText={setContent}
                    onFocus={() => {
                      setFocusedField('content');
                      setTimeout(() => {
                        scrollViewRef.current?.scrollTo({
                          y: Math.max(0, contentSectionY.current - 100),
                          animated: true,
                        });
                      }, 150);
                    }}
                    onBlur={() => setFocusedField(null)}
                    multiline
                    textAlignVertical="top"
                    scrollEnabled
                    underlineColorAndroid="transparent"
                    editable={true}
                  />
                </LinearGradient>
              </View>
                {attachments.length > 0 && (
                  <View style={styles.attachmentsList}>
                    <ThemedText style={styles.attachmentsLabel}>
                      Attachments ({attachments.length})
                    </ThemedText>
                    {attachments.map((attachment) => (
                      <View
                        key={attachment.id}
                        style={[
                          styles.attachmentItem,
                          { backgroundColor: isDark ? '#2A2A2A' : '#F5F5F5' },
                        ]}>
                        <TouchableOpacity
                          onPress={() => handleViewFile(attachment)}
                          style={styles.attachmentContent}
                          activeOpacity={0.7}>
                          <Ionicons
                            name={getFileIcon(attachment.type) as any}
                            size={20}
                            color={colors.tint}
                          />
                          <View style={styles.attachmentInfo}>
                            <ThemedText style={styles.attachmentName} numberOfLines={1}>
                              {attachment.name}
                            </ThemedText>
                            {attachment.size && (
                              <ThemedText style={styles.attachmentSize}>
                                {(attachment.size / 1024).toFixed(2)} KB
                              </ThemedText>
                            )}
                          </View>
                          <Ionicons name="eye-outline" size={18} color={colors.icon} />
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => removeAttachment(attachment.id)}
                          style={styles.removeAttachmentButton}>
                          <Ionicons name="close-circle" size={20} color="#FF3B30" />
                        </TouchableOpacity>
                      </View>
                    ))}
                  </View>
                )}
                {voiceNotes.length > 0 && (
                  <View style={styles.voiceNotesList}>
                    <ThemedText style={styles.attachmentsLabel}>
                      Voice Notes ({voiceNotes.length})
                    </ThemedText>
                    {voiceNotes.map((voiceNote) => (
                      <View
                        key={voiceNote.id}
                        style={[
                          styles.voiceNoteItem,
                          { backgroundColor: isDark ? '#2A2A2A' : '#F5F5F5' },
                        ]}>
                        <TouchableOpacity
                          onPress={() => {
                            if (playingVoiceNote === voiceNote.id) {
                              playVoiceNote(voiceNote);
                            } else {
                              playVoiceNote(voiceNote);
                            }
                          }}
                          style={styles.playButton}
                          activeOpacity={0.7}>
                          <Ionicons
                            name={
                              playingVoiceNote === voiceNote.id
                                ? (isPaused ? 'play-circle' : 'pause-circle')
                                : 'play-circle'
                            }
                            size={24}
                            color={colors.tint}
                          />
                        </TouchableOpacity>
                        <View style={styles.voiceNoteInfo}>
                          <ThemedText style={styles.voiceNoteLabel}>Voice Note</ThemedText>
                          {voiceNote.duration && (
                            <ThemedText style={styles.voiceNoteDuration}>
                              {playingVoiceNote === voiceNote.id 
                                ? `${formatDuration(playbackPosition)} / ${formatDuration(playbackDuration)}`
                                : formatDuration(voiceNote.duration)}
                            </ThemedText>
                          )}
                          {playingVoiceNote === voiceNote.id && playbackDuration > 0 && (
                            <Pressable
                              style={styles.progressBarContainer}
                              onLayout={(event) => {
                                const { width } = event.nativeEvent.layout;
                                setProgressBarWidths(prev => ({ ...prev, [voiceNote.id]: width }));
                              }}
                              onPress={handleProgressBarPress(voiceNote.id, progressBarWidths[voiceNote.id] || 0)}>
                              <View style={styles.progressBarBackground}>
                                <View 
                                  style={[
                                    styles.progressBar,
                                    { 
                                      width: `${(playbackPosition / playbackDuration) * 100}%`,
                                      backgroundColor: colors.tint,
                                    }
                                  ]} 
                                />
                              </View>
                            </Pressable>
                          )}
                        </View>
                        <TouchableOpacity
                          onPress={() => deleteVoiceNote(voiceNote.id)}
                          style={styles.removeVoiceNoteButton}>
                          <Ionicons name="close-circle" size={20} color="#FF3B30" />
                        </TouchableOpacity>
                      </View>
                    ))}
                  </View>
                )}
                {notificationEnabled && (
                  <View
                    style={[
                      styles.alarmIndicator,
                      { backgroundColor: isDark ? '#2A2A2A' : '#F5F5F5' },
                    ]}>
                    <Ionicons name="notifications" size={16} color={colors.tint} />
                    <ThemedText style={styles.alarmText}>
                      Notification icon is visible in status bar
                    </ThemedText>
                  </View>
                )}
                {isRecording && (
                  <View
                    style={[
                      styles.recordingIndicator,
                      { backgroundColor: isDark ? '#2A2A2A' : '#F5F5F5' },
                    ]}>
                    <View style={styles.recordingDot} />
                    <ThemedText style={styles.recordingText}>
                      Recording... {formatDuration(recordingDuration)}
                    </ThemedText>
                  </View>
                )}
                {pendingRecording && !isRecording && (
                  <View
                    style={[
                      styles.pendingRecordingContainer,
                      { backgroundColor: isDark ? '#2A2A2A' : '#F5F5F5' },
                    ]}>
                    <View style={styles.pendingRecordingInfo}>
                      <Ionicons name="mic-outline" size={18} color={colors.tint} />
                      <ThemedText style={styles.pendingRecordingText}>
                        Recording ready ({formatDuration(pendingRecording.duration)})
                      </ThemedText>
                    </View>
                    <View style={styles.pendingRecordingActions}>
                      <TouchableOpacity
                        onPress={discardPendingRecording}
                        style={styles.discardButton}
                        activeOpacity={0.7}>
                        <Ionicons name="close-circle" size={20} color="#FF3B30" />
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={savePendingRecording}
                        style={[
                          styles.saveRecordingButton,
                          { backgroundColor: isDark ? '#E91E63' : colors.tint },
                        ]}
                        activeOpacity={0.7}>
                        <Ionicons name="checkmark-circle" size={20} color="#FFFFFF" />
                        <ThemedText style={styles.saveRecordingButtonText}>Save</ThemedText>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}
            </>
          )}
          {isViewMode && voiceNotes.length > 0 && (
            <View style={styles.voiceNotesContainer}>
              <ThemedText type="subtitle" style={styles.attachmentsTitle}>
                Voice Notes ({voiceNotes.length})
              </ThemedText>
              {voiceNotes.map((voiceNote) => (
                <TouchableOpacity
                  key={voiceNote.id}
                  onPress={() => {
                    if (playingVoiceNote === voiceNote.id) {
                      // If playing, pause/resume; if paused, resume
                      playVoiceNote(voiceNote);
                    } else {
                      playVoiceNote(voiceNote);
                    }
                  }}
                  style={[
                    styles.voiceNoteItem,
                    { backgroundColor: isDark ? '#2A2A2A' : '#F5F5F5' },
                  ]}
                  activeOpacity={0.7}>
                  <Ionicons
                    name={
                      playingVoiceNote === voiceNote.id
                        ? (isPaused ? 'play-circle' : 'pause-circle')
                        : 'play-circle'
                    }
                    size={24}
                    color={colors.tint}
                  />
                  <View style={styles.voiceNoteInfo}>
                    <ThemedText style={styles.voiceNoteLabel}>Voice Note</ThemedText>
                    {voiceNote.duration && (
                      <ThemedText style={styles.voiceNoteDuration}>
                        {playingVoiceNote === voiceNote.id 
                          ? `${formatDuration(playbackPosition)} / ${formatDuration(playbackDuration)}`
                          : formatDuration(voiceNote.duration)}
                      </ThemedText>
                    )}
                    {playingVoiceNote === voiceNote.id && playbackDuration > 0 && (
                      <Pressable
                        style={styles.progressBarContainer}
                        onLayout={(event) => {
                          const { width } = event.nativeEvent.layout;
                          setProgressBarWidths(prev => ({ ...prev, [voiceNote.id]: width }));
                        }}
                        onPress={handleProgressBarPress(voiceNote.id, progressBarWidths[voiceNote.id] || 0)}>
                        <View style={styles.progressBarBackground}>
                          <View 
                            style={[
                              styles.progressBar,
                              { 
                                width: `${(playbackPosition / playbackDuration) * 100}%`,
                                backgroundColor: colors.tint,
                              }
                            ]} 
                          />
                        </View>
                      </Pressable>
                    )}
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          )}
          </ScrollView>
        </View>
      </ContentWrapper>

      {/* Image Viewer Modal */}
      <Modal
        visible={!!viewingImage}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setViewingImage(null)}>
        <View style={styles.modalOverlay}>
          <TouchableOpacity
            style={[styles.closeModalButton, { top: Math.max(insets.top, 50) }]}
            onPress={() => {
              console.log('Close button pressed');
              setViewingImage(null);
            }}
            activeOpacity={0.7}
            hitSlop={{ top: 20, bottom: 20, left: 20, right: 20 }}>
            <Ionicons name="close-circle" size={36} color="#FFFFFF" />
          </TouchableOpacity>
          <Pressable
            style={styles.modalBackdrop}
            onPress={() => {
              console.log('Backdrop pressed');
              setViewingImage(null);
            }}>
            <View style={styles.modalContent} />
          </Pressable>
          {viewingImage && (
            <Pressable
              style={styles.imageContainer}
              onPress={() => {
                // Prevent closing when tapping on image
              }}>
              <Image
                source={{ uri: viewingImage }}
                style={styles.fullImage}
                resizeMode="contain"
              />
            </Pressable>
          )}
        </View>
      </Modal>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  keyboardView: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 60, // Base padding, will be overridden with safe area insets
    paddingBottom: 16,
    borderBottomWidth: 1,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  backButton: {
    marginRight: 0,
  },
  headerNotificationIcon: {
    marginLeft: 4,
  },
  headerTitle: {
    flex: 1,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerIconButton: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 22,
  },
  saveButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  saveButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  menuButton: {
    padding: 4,
    marginRight: 8,
  },
  scrollContainer: {
    flex: 1,
    position: 'relative',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 24,
    flexGrow: 1,
  },
  contentInputWrapper: {
    flex: 1,
  },
  contentInputExpand: {
    flex: 1,
    minHeight: 200,
  },
  gradientBorder: {
    borderRadius: 8,
    padding: 2,
    marginBottom: 16,
  },
  gradientBorderFlex: {
    flex: 1,
  },
  noBorderContainer: {
    marginBottom: 16,
  },
  fieldWrapper: {
    marginBottom: 16,
    position: 'relative',
  },
  gradientBorderAbsolute: {
    position: 'absolute',
    top: -2,
    left: -2,
    right: -2,
    bottom: -2,
    borderRadius: 8,
    zIndex: -1,
  },
  titleInput: {
    fontSize: 24,
    fontWeight: 'bold',
    minHeight: 40,
    borderRadius: 6,
    padding: 12,
    borderWidth: 0,
  },
  titleView: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 16,
    minHeight: 40,
  },
  contentInput: {
    fontSize: 16,
    lineHeight: 24,
    borderRadius: 6,
    padding: 12,
    borderWidth: 0,
  },
  contentView: {
    fontSize: 16,
    lineHeight: 24,
    marginBottom: 16,
  },
  attachmentsContainerView: {
    marginTop: 8,
  },
  attachmentsSection: {
    marginTop: 20,
  },
  fixedButtonsContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: 16,
    paddingBottom: 20, // Base padding, will be overridden with safe area insets
    borderTopWidth: 1,
    backgroundColor: 'transparent',
    zIndex: 10,
    elevation: 10,
  },
  attachButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    borderRadius: 8,
    gap: 8,
  },
  attachButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  attachmentsList: {
    marginTop: 8,
  },
  attachmentsLabel: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
    opacity: 0.7,
  },
  attachmentsContainer: {
    marginTop: 20,
  },
  attachmentsTitle: {
    fontSize: 18,
    marginBottom: 12,
  },
  attachmentItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 8,
    marginBottom: 8,
    gap: 12,
  },
  attachmentInfo: {
    flex: 1,
  },
  attachmentName: {
    fontSize: 14,
    fontWeight: '500',
    marginBottom: 4,
  },
  attachmentSize: {
    fontSize: 12,
    opacity: 0.6,
  },
  removeAttachmentButton: {
    padding: 4,
  },
  attachmentContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.9)',
    position: 'relative',
  },
  modalBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 1,
  },
  modalContent: {
    width: '100%',
    height: '100%',
  },
  closeModalButton: {
    position: 'absolute',
    top: 50, // Base position, will be overridden with safe area insets
    right: 20,
    zIndex: 1000,
    padding: 4,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    borderRadius: 20,
  },
  imageContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 2,
  },
  fullImage: {
    width: Dimensions.get('window').width,
    height: Dimensions.get('window').height,
  },
  attachButtonsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  recordButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    borderRadius: 8,
    gap: 8,
  },
  recordingIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 8,
    marginBottom: 12,
    gap: 8,
  },
  recordingDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#FF3B30',
  },
  recordingText: {
    fontSize: 14,
    fontWeight: '600',
  },
  pendingRecordingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 8,
    marginBottom: 12,
    gap: 12,
  },
  pendingRecordingInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 8,
  },
  pendingRecordingText: {
    fontSize: 14,
    fontWeight: '500',
  },
  pendingRecordingActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  discardButton: {
    padding: 4,
  },
  saveRecordingButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    gap: 6,
  },
  saveRecordingButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  voiceNotesList: {
    marginTop: 12,
  },
  voiceNotesContainer: {
    marginTop: 20,
  },
  voiceNoteItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 8,
    marginBottom: 8,
    gap: 12,
  },
  playButton: {
    padding: 4,
  },
  voiceNoteInfo: {
    flex: 1,
  },
  voiceNoteLabel: {
    fontSize: 14,
    fontWeight: '500',
    marginBottom: 4,
  },
  voiceNoteDuration: {
    fontSize: 12,
    opacity: 0.6,
    marginBottom: 4,
  },
  progressBarContainer: {
    width: '100%',
    height: 20,
    marginTop: 4,
    justifyContent: 'center',
  },
  progressBarBackground: {
    width: '100%',
    height: 4,
    backgroundColor: 'rgba(0, 0, 0, 0.1)',
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressBar: {
    height: '100%',
    borderRadius: 2,
  },
  removeVoiceNoteButton: {
    padding: 4,
  },
  fontMenuOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  fontMenuModal: {
    width: '90%',
    maxWidth: 400,
    borderRadius: 12,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 10,
  },
  fontMenuTitle: {
    fontSize: 20,
    marginBottom: 20,
    textAlign: 'center',
  },
  fontSection: {
    marginBottom: 24,
  },
  fontSectionTitle: {
    fontSize: 16,
    marginBottom: 12,
  },
  fontSizeOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  fontSizeOption: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E0E0E0',
    minWidth: 60,
    alignItems: 'center',
  },
  fontSizeOptionText: {
    fontSize: 16,
    fontWeight: '600',
  },
  fontStyleOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  fontStyleOption: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E0E0E0',
    minWidth: 100,
    alignItems: 'center',
  },
  fontStyleOptionText: {
    fontSize: 16,
  },
  fontMenuButtons: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
  },
  fontMenuCancelButton: {
    flex: 1,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    borderWidth: 1,
  },
  fontMenuCancelButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  fontMenuApplyButton: {
    flex: 1,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  fontMenuApplyButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  alarmButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    borderRadius: 8,
    gap: 8,
  },
  alarmIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 8,
    marginTop: 8,
    gap: 8,
  },
  alarmIndicatorView: {
    marginTop: 16,
    marginBottom: 8,
  },
  alarmText: {
    flex: 1,
    fontSize: 14,
  },
  cancelAlarmButton: {
    padding: 4,
  },
  alarmSection: {
    marginBottom: 20,
  },
  dateTimePickerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 8,
    gap: 12,
    marginTop: 8,
  },
  dateTimeText: {
    fontSize: 16,
    fontWeight: '500',
  },
  iosPickerContainer: {
    marginVertical: 20,
    height: 200,
  },
  iosPicker: {
    height: 200,
  },
  removeSoundButton: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 8,
    marginTop: 8,
    gap: 8,
  },
  removeSoundText: {
    fontSize: 14,
    fontWeight: '500',
  },
});
