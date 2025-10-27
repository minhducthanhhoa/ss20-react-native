import React, { useState, useRef } from 'react';
import { 
  View, 
  Text, 
  Button, 
  StyleSheet, 
  TouchableOpacity, 
  Alert, 
  Dimensions, 
  Image,
  ActivityIndicator,
  Platform,
} from 'react-native';

import { 
  Camera, 
  PermissionStatus as CameraPermissionStatus,
  useCameraPermissions, 
  CameraCapturedPicture,
  CameraType, 
  FlashMode,
} from 'expo-camera'; 
import * as ImagePicker from 'expo-image-picker'; 
import { Video, ResizeMode } from 'expo-av'; 
import * as ImageManipulator from 'expo-image-manipulator';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import axios from 'axios'; 

const CLOUD_NAME = 'dzerwqik7g'; 
const UPLOAD_PRESET = 'my_image'; 
const CLOUDINARY_URL = `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/upload`; 

const COMPRESS_QUALITY = 0.7; 
const RESIZE_WIDTH = 1080;   

const CameraComponent = Camera as unknown as React.FC<any>; 
const { width, height } = Dimensions.get('window');

type MediaAsset = (CameraCapturedPicture & { mediaType: 'photo' | 'video' }) | null;
type CameraMode = 'photo' | 'video';

const getVietnameseStatus = (status: CameraPermissionStatus | ImagePicker.PermissionStatus | null | undefined): string => {
  switch (status) {
    case CameraPermissionStatus.GRANTED: 
    case ImagePicker.PermissionStatus.GRANTED:
        return 'Đã cấp (Granted)';
    case CameraPermissionStatus.DENIED: 
    case ImagePicker.PermissionStatus.DENIED:
        return 'Đã từ chối (Denied)';
    case CameraPermissionStatus.UNDETERMINED: 
    case ImagePicker.PermissionStatus.UNDETERMINED:
    case null: 
    case undefined: 
        return 'Chưa xác định (Undetermined)';
    default: 
        return 'Không rõ';
  }
};

const getNextFlashMode = (currentMode: FlashMode): FlashMode => {
    switch (currentMode) {
        case 'off' as FlashMode: return 'on' as FlashMode;
        case 'on' as FlashMode: return 'auto' as FlashMode;
        case 'auto' as FlashMode: return 'off' as FlashMode;
        default: return 'off' as FlashMode;
    }
};

const getFlashIcon = (mode: FlashMode): string => {
    switch (mode) {
        case 'off' as FlashMode: return 'flash-off-outline';
        case 'on' as FlashMode: return 'flash-sharp';
        case 'auto' as FlashMode: return 'flash-auto-outline';
        default: return 'flash-off-outline';
    }
};

const CameraScreen = () => {
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [mediaLibraryPermission, requestMediaLibraryPermission] = ImagePicker.useMediaLibraryPermissions();
 
  const [cameraType, setCameraType] = useState('back' as CameraType); 
  const [flashMode, setFlashMode] = useState('off' as FlashMode);     
  
  const [capturedAsset, setCapturedAsset] = useState<MediaAsset>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [showCameraView, setShowCameraView] = useState(false); 
  const [cameraMode, setCameraMode] = useState<CameraMode>('photo');
  const [isRecording, setIsRecording] = useState(false);

  const cameraRef = useRef<any>(null); 
  const videoRef = useRef<Video>(null);

  const handleRequestPermissions = async () => {
    let camResponse = await requestCameraPermission();
    let mediaResponse = await requestMediaLibraryPermission();

    if (camResponse.status !== CameraPermissionStatus.GRANTED || mediaResponse.status !== ImagePicker.PermissionStatus.GRANTED) {
      Alert.alert("Lỗi quyền", "Vui lòng cấp cả quyền truy cập Camera và Thư viện ảnh/video.");
    }
  };

  const toggleCameraType = () => {
    setCameraType((current: CameraType) => (current === 'back' ? 'front' : 'back') as CameraType);
  };

  const toggleFlashMode = () => {
    setFlashMode(getNextFlashMode);
  };

  const handleCaptureStart = async () => {
    if (!cameraRef.current) return;

    if (cameraMode === 'photo') {
      try {
        const originalPhoto = await cameraRef.current.takePictureAsync({
          quality: 1, 
          base64: false, exif: true,
        });

        const manipulatedImage = await ImageManipulator.manipulateAsync(
            originalPhoto.uri,
            [
                { resize: { width: RESIZE_WIDTH } },
            ],
            { compress: COMPRESS_QUALITY, format: ImageManipulator.SaveFormat.JPEG }
        );
        
        setCapturedAsset({
            uri: manipulatedImage.uri, 
            width: manipulatedImage.width, 
            height: manipulatedImage.height, 
            mediaType: 'photo'
        } as MediaAsset);

      } catch (error) {
        console.error("Lỗi khi chụp ảnh hoặc tối ưu hóa:", error);
        Alert.alert("Lỗi", "Không thể chụp hoặc tối ưu hóa ảnh.", [{ text: "OK" }]);
      }
    } else {
      
      setIsRecording(true);
      try {
        const video = await cameraRef.current.recordAsync({
          quality: '720p', 
          maxDuration: 60, 
        });
        setCapturedAsset({...video, mediaType: 'video'});
      } catch (error) {
        console.error("Lỗi khi quay video:", error);
        Alert.alert("Lỗi", "Không thể bắt đầu quay video.", [{ text: "OK" }]);
      } finally {
        if (isRecording) setIsRecording(false); 
      }
    }
  };
  
  const handleStopRecording = () => {
    if (cameraRef.current && isRecording) {
      cameraRef.current.stopRecording();
      setIsRecording(false);
    }
  };

  const handlePickMedia = async () => {
    if (mediaLibraryPermission?.status !== ImagePicker.PermissionStatus.GRANTED) {
        Alert.alert("Yêu cầu quyền", "Ứng dụng cần quyền truy cập Thư viện ảnh/video.", [{ text: "OK" }]);
        return;
    }

    let result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.All, 
      allowsEditing: true,
      quality: 1,
    });

    if (!result.canceled && result.assets && result.assets.length > 0) {
      const selectedAsset = result.assets[0];
      const type = selectedAsset.type === 'video' ? 'video' : 'photo';

      const uri = Platform.OS === 'ios' ? selectedAsset.uri.replace('file://', '') : selectedAsset.uri;

      setCapturedAsset({
        uri: uri,
        width: selectedAsset.width,
        height: selectedAsset.height,
        mediaType: type,
      } as MediaAsset); 
      setShowCameraView(false); 
    }
  };

  const handleContinue = async () => {
    if (!capturedAsset || isUploading) return;
    
    setIsUploading(true);
    
    const formData = new FormData();
    const isVideo = capturedAsset.mediaType === 'video';
    const filename = capturedAsset.uri.split('/').pop() || (isVideo ? 'video.mp4' : 'photo.jpg');
    const mimeType = isVideo ? 'video/mp4' : 'image/jpeg'; 

    const uri = Platform.OS === 'android' ? capturedAsset.uri : capturedAsset.uri.replace('file://', '');

    formData.append('file', {
      uri: uri,
      type: mimeType, 
      name: filename,
    } as any); 
    
    formData.append('upload_preset', UPLOAD_PRESET);

    try {
      const response = await axios.post(CLOUDINARY_URL, formData, {
        headers: { 'Content-Type': 'multipart/form-data', },
      });

      if (response.data && response.data.secure_url) {
        Alert.alert("Upload thành công!", `Media đã được upload.`);
        setCapturedAsset(null); 
        setShowCameraView(false); 
      } else {
        Alert.alert("Upload thất bại!", "Cloudinary phản hồi không hợp lệ.");
      }
    } catch (error: any) {
      Alert.alert("Upload thất bại!", "Vui lòng kiểm tra lại cấu hình.");
    } finally {
      setIsUploading(false);
    }
  };

  const handleRetake = () => {
    setCapturedAsset(null); 
  };

  if (capturedAsset) {
    const isVideo = capturedAsset.mediaType === 'video';
    return (
      <View style={styles.cameraScreen}>
        
        {isVideo ? (
          <Video
            ref={videoRef}
            style={styles.fullScreen}
            source={{ uri: capturedAsset.uri }}
            useNativeControls 
            resizeMode={ResizeMode.COVER} 
            isLooping
            shouldPlay 
          />
        ) : (
          <Image 
            source={{ uri: capturedAsset.uri }} 
            style={styles.fullScreen} 
          />
        )}
        
        {isUploading && (
          <View style={styles.loadingOverlay}>
            <ActivityIndicator size="large" color="#fff" />
            <Text style={styles.loadingText}>Đang upload media...</Text>
          </View>
        )}

        <SafeAreaView style={styles.overlayContainer}>
          <View style={styles.controlBar}>
            
            <TouchableOpacity 
              style={[styles.previewButton, isUploading && styles.disabledButton]} 
              onPress={handleRetake}
              disabled={isUploading}
            >
              <Text style={styles.previewButtonText}>CHỤP LẠI</Text>
            </TouchableOpacity>
            
            <View style={{ flex: 1 }} /> 
            
            <TouchableOpacity 
              style={[styles.previewButton, styles.continueButton, isUploading && styles.disabledButton]} 
              onPress={handleContinue}
              disabled={isUploading}
            >
              <Text style={styles.previewButtonText}>
                {isUploading ? 'ĐANG XỬ LÝ...' : 'TIẾP TỤC'}
              </Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  const cameraStatus = cameraPermission?.status; 
  const mediaLibraryStatus = mediaLibraryPermission?.status;
  const allPermissionsGranted = cameraStatus === CameraPermissionStatus.GRANTED && mediaLibraryStatus === ImagePicker.PermissionStatus.GRANTED;

  if (!allPermissionsGranted) {
      return (
          <View style={styles.permissionContainer}>
              <Text style={styles.header}>Yêu cầu Quyền truy cập</Text>
              <Text style={styles.deniedHint}>Ứng dụng cần cả quyền truy cập Camera và Thư viện Ảnh/Video.</Text>
              <Button onPress={handleRequestPermissions} title="YÊU CẦU QUYỀN" color="#007AFF" /> 
              <Text style={styles.statusText}>Trạng thái Camera: {getVietnameseStatus(cameraStatus)}</Text>
              <Text style={styles.statusText}>Trạng thái Thư viện: {getVietnameseStatus(mediaLibraryStatus)}</Text>
          </View>
      );
  }

  if (showCameraView) {
    const isVideoMode = cameraMode === 'video';
    const captureIconName = isVideoMode 
      ? (isRecording ? 'stop-circle' : 'videocam') 
      : 'camera'; 

    return (
      <View style={styles.cameraScreen}>
        <SafeAreaView style={styles.backButtonContainer}>
          <TouchableOpacity onPress={() => setShowCameraView(false)} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color="white" />
          </TouchableOpacity>
        </SafeAreaView>

        <CameraComponent 
            style={styles.fullScreen} 
            type={cameraType} 
            flashMode={flashMode} 
            ref={cameraRef}
        > 
          
          {isRecording && (
            <View style={styles.recordingIndicator}>
              <ActivityIndicator size="small" color="#FF3B30" />
              <Text style={styles.recordingText}>ĐANG QUAY</Text>
            </View>
          )}

          <SafeAreaView style={styles.overlayContainer}>
            <View style={styles.topControlBar}>
                {!isVideoMode && (
                    <TouchableOpacity onPress={toggleFlashMode} style={styles.controlButton}>
                        <Ionicons name={getFlashIcon(flashMode) as any} size={30} color="white" />
                    </TouchableOpacity>
                )}
                <View style={{ flex: 1 }} />
                <TouchableOpacity onPress={toggleCameraType} style={styles.controlButton}>
                    <Ionicons name="camera-reverse-outline" size={30} color="white" />
                </TouchableOpacity>
            </View>
            <View style={styles.modeToggleBar}>
              <TouchableOpacity onPress={() => setCameraMode('photo')} style={styles.modeButton}>
                <Text style={[styles.modeText, cameraMode === 'photo' && styles.modeTextActive]}>Ảnh</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setCameraMode('video')} style={styles.modeButton}>
                <Text style={[styles.modeText, cameraMode === 'video' && styles.modeTextActive]}>Video</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.controlBar}>
              <View style={{ flex: 1 }} /> 
              <TouchableOpacity 
                style={[styles.captureButton, isRecording && styles.recordingButton]} 
                onPress={isRecording ? handleStopRecording : handleCaptureStart}
              >
                <Ionicons 
                  name={captureIconName as any}
                  size={isVideoMode ? (isRecording ? 30 : 40) : 32} 
                  color={isVideoMode ? (isRecording ? 'white' : 'red') : 'black'} 
                  style={styles.captureIcon} 
                />
              </TouchableOpacity>

              <View style={{ flex: 1 }} /> 
            </View>
          </SafeAreaView>
        </CameraComponent>
      </View>
    );
  }

  return (
    <View style={styles.choiceContainer}>
      <Text style={styles.header}>Chọn Nguồn Media</Text>
      
      <TouchableOpacity 
        style={styles.choiceButton} 
        onPress={() => setShowCameraView(true)}
      >
        <Ionicons name="camera-outline" size={30} color="#007AFF" />
        <Text style={styles.choiceButtonText}>CHỤP / QUAY MỚI</Text>
      </TouchableOpacity>
      
      <TouchableOpacity 
        style={styles.choiceButton} 
        onPress={handlePickMedia}
      >
        <Ionicons name="folder-open-outline" size={30} color="#007AFF" />
        <Text style={styles.choiceButtonText}>CHỌN TỪ THƯ VIỆN</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  choiceContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20, backgroundColor: '#f8f8f8', },
  choiceButton: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'white', padding: 20, marginVertical: 10, borderRadius: 10, width: '80%', justifyContent: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 3.84, elevation: 5, },
  choiceButtonText: { marginLeft: 10, fontSize: 18, fontWeight: 'bold', color: '#007AFF', },
  fullScreen: { width: width, height: height, position: 'absolute', top: 0, left: 0, },
  overlayContainer: { flex: 1, backgroundColor: 'transparent', justifyContent: 'space-between', paddingBottom: 20, },
  topControlBar: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: 20, paddingTop: 10, backgroundColor: 'rgba(0,0,0,0.3)', },
  controlButton: { padding: 10, marginLeft: 20, },
  controlBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingVertical: 15, backgroundColor: 'rgba(0,0,0,0.6)', width: '100%', },
  backButtonContainer: { position: 'absolute', top: 0, left: 0, zIndex: 100, },
  backButton: { padding: 20, },
  modeToggleBar: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', paddingVertical: 10, backgroundColor: 'rgba(0,0,0,0.5)', position: 'absolute', bottom: 90, width: '100%', },
  modeButton: { paddingHorizontal: 15, },
  modeText: { color: 'white', fontSize: 16, opacity: 0.6, fontWeight: 'bold', },
  modeTextActive: { opacity: 1.0, color: '#007AFF', },
  recordingIndicator: { position: 'absolute', top: 80, left: 20, flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(0, 0, 0, 0.5)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 4, zIndex: 1, },
  recordingText: { color: '#FF3B30', marginLeft: 5, fontWeight: 'bold', },
  captureButton: { width: 70, height: 70, borderRadius: 35, backgroundColor: 'white', justifyContent: 'center', alignItems: 'center', borderWidth: 4, borderColor: 'white', padding: 4, elevation: 2, },
  recordingButton: { backgroundColor: '#FF3B30', borderColor: 'red', },
  captureIcon: { width: 32, height: 32, textAlign: 'center', lineHeight: 32, },
  permissionContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20, backgroundColor: '#fff', },
  header: { fontSize: 24, fontWeight: 'bold', marginBottom: 40, },
  statusText: { marginTop: 10, fontSize: 16, color: '#555', },
  deniedHint: { marginTop: 10, fontSize: 16, color: 'red', textAlign: 'center', paddingHorizontal: 20, marginBottom: 20, },
  cameraScreen: { flex: 1, backgroundColor: 'black', },
  previewButton: { paddingVertical: 10, paddingHorizontal: 20, backgroundColor: '#FF3B30', borderRadius: 5, marginHorizontal: 10, minWidth: 100, alignItems: 'center', },
  continueButton: { backgroundColor: '#007AFF', },
  previewButtonText: { color: 'white', fontSize: 16, fontWeight: 'bold', },
  disabledButton: { opacity: 0.5, },
  loadingOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0, 0, 0, 0.7)', justifyContent: 'center', alignItems: 'center', zIndex: 10, },
  loadingText: { color: '#fff', marginTop: 10, fontSize: 16, }
});

export default CameraScreen;