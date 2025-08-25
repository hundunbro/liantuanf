import React, { useState, useContext, useEffect } from 'react';
import { Card, Button, Tag, message, Modal, Tooltip } from 'antd';
import { CalendarOutlined, EnvironmentOutlined, TeamOutlined, UserAddOutlined, CloseCircleOutlined, CheckCircleOutlined } from '@ant-design/icons';
import { Link, useNavigate } from 'react-router-dom';
import { activityAPI } from '../api/api';
import { AuthContext } from '../contexts/AuthContext';
import dayjs from 'dayjs';

interface Activity {
  id: number;
  title: string;
  description: string;
  location: string;
  start_time: string;
  end_time: string;
  status: string;
  club_name: string;
  points: number;
  max_participants: number;
  current_participants: number;
  image_url?: string;
  is_joined?: boolean;
}

interface ActivityCardProps {
  activity: Activity;
  onJoinSuccess?: () => void;
}

const ActivityCard: React.FC<ActivityCardProps> = ({ activity, onJoinSuccess }) => {
  const { isAuthenticated, user } = useContext(AuthContext);
  const [joining, setJoining] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const navigate = useNavigate();

  // 使用本地state来管理活动的报名状态，确保UI正确显示
  const [localActivity, setLocalActivity] = useState<Activity>({ ...activity });

  // 当传入的activity属性变化时，更新本地状态
  useEffect(() => {
    console.log(`[ActivityCard] 活动${activity.id}状态更新:`, {
      title: activity.title,
      is_joined: activity.is_joined
    });
    setLocalActivity({ ...activity });
  }, [activity, activity.is_joined]);

  // 监听活动状态变化事件
  useEffect(() => {
    const handleActivityStatusChange = (event: CustomEvent) => {
      const { activityId, isJoined } = event.detail;

      // 只处理当前活动的状态变化
      if (activityId === localActivity.id) {
        console.log(`[ActivityCard] 收到活动${activityId}状态变化事件:`, { isJoined });
        setLocalActivity(prev => ({
          ...prev,
          is_joined: isJoined
        }));
      }
    };

    // 添加自定义事件监听器
    window.addEventListener('activity-status-changed', handleActivityStatusChange as EventListener);

    // 组件卸载时移除监听器
    return () => {
      window.removeEventListener('activity-status-changed', handleActivityStatusChange as EventListener);
    };
  }, [localActivity.id]);

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'upcoming':
        return '即将开始';
      case 'ongoing':
        return '进行中';
      case 'completed':
        return '已结束';
      case 'pending':
        return '待审核';
      case 'rejected':
        return '已拒绝';
      default:
        return '未知';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'upcoming':
        return 'blue';
      case 'ongoing':
        return 'green';
      case 'completed':
        return 'gray';
      case 'pending':
        return 'orange';
      case 'rejected':
        return 'red';
      default:
        return 'default';
    }
  };

  // 判断是否可以报名
  const canRegister = (activity: Activity): boolean => {
    if (!activity || activity.status === 'completed' ||
      activity.status === 'pending' || activity.status === 'rejected')
      return false;

    if (activity.is_joined) return false;
    if (activity.current_participants >= activity.max_participants) return false;

    // 活动状态为upcoming或正在进行中但仍在开始后1小时内可以报名
    const now = new Date();
    const startTime = new Date(activity.start_time);
    const oneHourAfterStart = new Date(startTime);
    oneHourAfterStart.setHours(startTime.getHours() + 1);

    return activity.status === 'upcoming' || (activity.status === 'ongoing' && now <= oneHourAfterStart);
  };

  // 判断是否可以取消报名
  const canCancelRegistration = (activity: Activity): boolean => {
    if (!activity || !activity.is_joined) return false;

    // 只有活动开始前可以取消报名
    const now = new Date();
    const startTime = new Date(activity.start_time);

    return now < startTime;
  };

  const handleJoinActivity = async () => {
    if (!isAuthenticated) {
      message.warning('请先登录');
      navigate('/login');
      return;
    }

    try {
      setJoining(true);
      const response = await activityAPI.joinActivity(localActivity.id);

      // 不再需要额外调用getActivityById，使用API返回的活动数据
      const updatedActivity = response.data.activity;

      // 显示成功弹框而不是简单的信息提示
      Modal.success({
        title: '报名成功',
        content: (
          <div>
            <p>您已成功报名参加"{localActivity.title}"活动！</p>
            <p>活动信息：</p>
            <ul>
              <li>时间：{dayjs(localActivity.start_time).format('YYYY-MM-DD HH:mm')} 至 {dayjs(localActivity.end_time).format('YYYY-MM-DD HH:mm')}</li>
              <li>地点：{localActivity.location}</li>
              <li>积分：{localActivity.points} 分</li>
            </ul>
            <p>请准时参加活动！</p>
          </div>
        ),
        onOk: () => {
          // 如果提供了成功回调，则调用
          if (onJoinSuccess) {
            onJoinSuccess();
          }
        }
      });

      // 更新本地活动状态
      setLocalActivity({
        ...updatedActivity,
        is_joined: true  // 确保界面显示为已报名状态
      });

      // 发送自定义事件通知活动状态更新
      window.dispatchEvent(new CustomEvent('activity-status-changed', {
        detail: {
          activityId: localActivity.id,
          isJoined: true
        }
      }));

      // 重置加载状态
      setJoining(false);

    } catch (error: any) {
      console.error('报名活动失败', error);
      if (error.response && error.response.data && error.response.data.message) {
        message.error(error.response.data.message);
      } else {
        message.error('报名失败，请稍后重试');
      }
      setJoining(false);
    }
  };

  const handleLeaveActivity = async () => {
    if (!isAuthenticated) {
      message.warning('请先登录');
      navigate('/login');
      return;
    }

    try {
      setLeaving(true);
      const response = await activityAPI.leaveActivity(localActivity.id);

      // 不再需要额外调用getActivityById，使用API返回的活动数据
      const updatedActivity = response.data.activity;

      message.success('已取消报名');

      // 更新本地活动状态
      setLocalActivity({
        ...updatedActivity,
        is_joined: false // 确保界面显示为未报名状态
      });

      // 发送自定义事件通知活动状态更新
      window.dispatchEvent(new CustomEvent('activity-status-changed', {
        detail: {
          activityId: localActivity.id,
          isJoined: false
        }
      }));

      // 如果提供了成功回调，则调用
      if (onJoinSuccess) {
        onJoinSuccess();
      }

      // 重置加载状态
      setLeaving(false);
    } catch (error: any) {
      console.error('取消报名失败', error);
      if (error.response && error.response.data && error.response.data.message) {
        message.error(error.response.data.message);
      } else {
        message.error('取消报名失败，请稍后重试');
      }
      setLeaving(false);
    }
  };

  const showJoinConfirm = () => {
    Modal.confirm({
      title: '确认报名',
      content: `确定要报名参加"${localActivity.title}"活动吗？`,
      onOk: handleJoinActivity,
    });
  };

  const showLeaveConfirm = () => {
    Modal.confirm({
      title: '确认取消报名',
      content: `确定要取消报名"${localActivity.title}"活动吗？`,
      onOk: handleLeaveActivity,
    });
  };

  return (
    <Card
      hoverable
      cover={
        localActivity.image_url ? (
          <Link to={`/activities/${localActivity.id}`}>
            <div style={{ height: 180, overflow: 'hidden' }}>
              <img
                src={`http://localhost:5000${localActivity.image_url}`}
                alt={localActivity.title}
                style={{ width: '100%', objectFit: 'cover' }}
              />
            </div>
          </Link>
        ) : (
          <Link to={`/activities/${localActivity.id}`}>
            <div
              style={{
                height: 180,
                background: '#f5f5f5',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              <CalendarOutlined style={{ fontSize: 48, color: '#1890ff' }} />
            </div>
          </Link>
        )
      }
      actions={[
        <Link to={`/activities/${localActivity.id}`}>查看详情</Link>,
        isAuthenticated && localActivity.is_joined ? (
          // 已报名用户
          canCancelRegistration(localActivity) ? (
            // 可以取消报名
            <Button
              type="link"
              icon={<CloseCircleOutlined />}
              style={{ color: '#ff4d4f' }}
              onClick={showLeaveConfirm}
            >
              取消报名
            </Button>
          ) : (
            // 不可取消报名
            <Tooltip title="活动开始后无法取消报名">
              <span style={{ color: '#52c41a' }}>
                <CheckCircleOutlined /> 已报名
              </span>
            </Tooltip>
          )
        ) : isAuthenticated && canRegister(localActivity) ? (
          // 可以报名但未报名
          <Button
            type="link"
            icon={<UserAddOutlined />}
            loading={joining}
            onClick={showJoinConfirm}
          >
            立即报名
          </Button>
        ) : null
      ]}
    >
      <div style={{ position: 'absolute', top: 10, right: 10, zIndex: 1 }}>
        <Tag color={getStatusColor(localActivity.status)}>
          {getStatusLabel(localActivity.status)}
        </Tag>
      </div>

      <Card.Meta
        title={<Link to={`/activities/${localActivity.id}`}>{localActivity.title}</Link>}
        description={
          <div>
            <div style={{ marginBottom: 8 }}>
              <EnvironmentOutlined style={{ marginRight: 5 }} />
              {localActivity.location}
            </div>
            <div style={{ marginBottom: 8 }}>
              <CalendarOutlined style={{ marginRight: 5 }} />
              {dayjs(localActivity.start_time).format('YYYY-MM-DD HH:mm')}
            </div>
            <div style={{ marginBottom: 8 }}>
              <TeamOutlined style={{ marginRight: 5 }} />
              {localActivity.club_name}
            </div>
            <div>
              <span style={{ color: '#f50', fontWeight: 'bold' }}>{localActivity.points} 积分</span>
              <span style={{ float: 'right', color: '#999' }}>
                {localActivity.current_participants}/{localActivity.max_participants} 人
              </span>
            </div>
          </div>
        }
      />
    </Card>
  );
};

export default ActivityCard; 